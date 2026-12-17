import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  set,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref as storageRef,
  uploadBytes,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyDvhawhIMZkgE9MYI4E3DQxYT-0XsIwBgU",
  authDomain: "assignment3cms.firebaseapp.com",
  projectId: "assignment3cms",
  databaseURL: "https://assignment3cms-default-rtdb.firebaseio.com",
  storageBucket: "assignment3cms.firebasestorage.app",
  messagingSenderId: "97903329610",
  appId: "1:97903329610:web:51d018283e567a482381b3"
};

const firebaseConfigured = Object.values(firebaseConfig).every(value => value && !value.startsWith("YOUR_"));
const app = firebaseConfigured ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const database = app ? getDatabase(app) : null;
const storage = app ? getStorage(app) : null;

const publicScreen = document.querySelector("#public-screen");
const publicMessage = document.querySelector("#public-message");
const publicMenuList = document.querySelector("#public-menu-list");
const publicReviewList = document.querySelector("#public-review-list");
const publicReviewDialog = document.querySelector("#public-review-dialog");
const publicReviewForm = document.querySelector("#public-review-form");
const publicReviewMenuSelect = document.querySelector("#public-review-menu");
const publicReviewFormMessage = document.querySelector("#public-review-message");
const loginScreen = document.querySelector("#login-screen");
const appScreen = document.querySelector("#app-screen");
const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const appMessage = document.querySelector("#app-message");
const menuDialog = document.querySelector("#menu-dialog");
const menuForm = document.querySelector("#menu-form");
const menuFormMessage = document.querySelector("#menu-form-message");
const menuImageInput = document.querySelector("#menu-image");
const menuCurrentImage = document.querySelector("#menu-current-image");

let reviewRecords = {};
let menuRecords = {};
let reviewComments = {};
let editingMenuId = null;
let unsubscribeReviews = null;
let unsubscribeMenu = null;
let unsubscribeComments = null;
let messageTimer = null;
let adminLoginOpen = false;

function showAppMessage(message) {
  appMessage.textContent = message;
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => {
    appMessage.textContent = "";
  }, 5000);
}

function showPublicMessage(message) {
  publicMessage.textContent = message;
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => {
    publicMessage.textContent = "";
  }, 5000);
}

function publicRulesHint(error) {
  const message = error.message || "Unknown Firebase error";
  const denied = error.code === "PERMISSION_DENIED" || message.toLowerCase().includes("permission_denied");
  const detail = message.replace(/[.!?]+$/, "");
  return denied ? `${detail}. Publish database.rules.json to enable public access.` : message;
}

function setFormMessage(element, message = "") {
  element.textContent = message;
}

function recordsInOrder(records) {
  return Object.values(records).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
}

function getMenuReviews(menuId) {
  return Object.values(reviewRecords).filter(record => record.ramen_menu_id === menuId);
}

function getReviewCount(menuId) {
  return getMenuReviews(menuId).length;
}

function getMenuRatings(menuId) {
  return getMenuReviews(menuId)
    .map(record => Number(record.reviewer_rating))
    .filter(rating => Number.isInteger(rating) && rating >= 1 && rating <= 5);
}

function getMenuRating(menuId) {
  const ratings = getMenuRatings(menuId);
  if (ratings.length === 0) return 0;
  return Math.round((ratings.reduce((total, rating) => total + rating, 0) / ratings.length) * 10) / 10;
}

function commentsInOrder(reviewId) {
  return Object.values(reviewComments[reviewId] || {}).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

function addEmptyState(container, message) {
  const empty = document.createElement("p");
  empty.className = "empty-state";
  empty.textContent = message;
  container.replaceChildren(empty);
}

function createActionButton(label, action, id) {
  const button = document.createElement("button");
  button.className = "small-action";
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", () => action(id));
  return button;
}

function createImageWrap(imageUrl, altText) {
  const imageWrap = document.createElement("div");
  imageWrap.className = "review-image-wrap";
  if (imageUrl) {
    const image = document.createElement("img");
    image.className = "review-image";
    image.src = imageUrl;
    image.alt = altText;
    image.loading = "lazy";
    imageWrap.append(image);
  } else {
    const placeholder = document.createElement("span");
    placeholder.className = "image-placeholder";
    placeholder.setAttribute("aria-hidden", "true");
    placeholder.textContent = "🍜";
    imageWrap.append(placeholder);
  }
  return imageWrap;
}

function createReviewCard(record, showMenuName = true) {
  const card = document.createElement("article");
  card.className = "review-card";
  const menuItem = menuRecords[record.ramen_menu_id];
  const imageAlt = record.image
    ? `Review by ${record.reviewer_name || "guest"}`
    : `${menuItem?.name || "Ramen"} menu item`;
  card.append(createImageWrap(record.image || menuItem?.image, imageAlt));

  const body = document.createElement("div");
  body.className = "review-card-body";
  const title = document.createElement("h3");
  title.textContent = record.reviewer_name || "Anonymous reviewer";
  const byline = document.createElement("p");
  byline.className = "review-byline";
  const ratingText = Number(record.reviewer_rating) > 0 ? `★ ${record.reviewer_rating}/5` : "Not rated";
  byline.textContent = showMenuName
    ? `${menuItem ? `Reviewing ${menuItem.name}` : "Menu item not found"} · ${ratingText}`
    : ratingText;
  const excerpt = document.createElement("p");
  excerpt.className = "review-excerpt";
  excerpt.textContent = record.reviewer_content || "";
  const actions = document.createElement("div");
  actions.className = "review-card-actions";
  const actionGroup = document.createElement("div");
  actionGroup.className = "card-action-group";
  actionGroup.append(createActionButton("Delete", deleteReview, record.id));
  actions.append(actionGroup);
  body.append(title, byline, excerpt, actions);
  card.append(body);

  const comments = commentsInOrder(record.id);
  const commentSection = document.createElement("section");
  commentSection.className = "review-comment-section";
  const commentHeading = document.createElement("h4");
  commentHeading.textContent = `Comments (${comments.length})`;
  const commentList = document.createElement("div");
  commentList.className = "review-comment-list";
  if (comments.length === 0) {
    const empty = document.createElement("p");
    empty.className = "review-comment-empty";
    empty.textContent = "No comments yet.";
    commentList.append(empty);
  } else {
    commentList.replaceChildren(...comments.map(comment => {
      const item = document.createElement("article");
      item.className = "review-comment";
      const meta = document.createElement("p");
      meta.className = "review-comment-meta";
      const author = document.createElement("strong");
      author.textContent = comment.author || "Admin";
      const timestamp = document.createElement("time");
      const createdAt = Number(comment.createdAt);
      const createdDate = new Date(createdAt);
      if (Number.isFinite(createdAt) && !Number.isNaN(createdDate.getTime())) {
        timestamp.dateTime = createdDate.toISOString();
        timestamp.textContent = createdDate.toLocaleString();
      }
      meta.append(author, timestamp);
      const content = document.createElement("p");
      content.className = "review-comment-content";
      content.textContent = comment.content || "";
      item.append(meta, content);
      return item;
    }));
  }
  const commentForm = document.createElement("form");
  commentForm.className = "review-comment-form";
  const commentInput = document.createElement("textarea");
  commentInput.maxLength = 1000;
  commentInput.rows = 2;
  commentInput.placeholder = "Write a comment...";
  commentInput.setAttribute("aria-label", `Comment on ${record.reviewer_name || "this"} review`);
  commentInput.required = true;
  const submitButton = document.createElement("button");
  submitButton.className = "button button-dark button-small";
  submitButton.type = "submit";
  submitButton.textContent = "Post comment";
  commentForm.append(commentInput, submitButton);
  commentForm.addEventListener("submit", event => {
    event.preventDefault();
    postReviewComment(record.id, commentInput, submitButton);
  });
  commentSection.append(commentHeading, commentList, commentForm);
  card.append(commentSection);
  return card;
}

function renderReviews() {
  const list = document.querySelector("#review-list");
  const recent = document.querySelector("#recent-reviews");
  const records = recordsInOrder(reviewRecords);
  document.querySelector("#review-count").textContent = String(records.length);
  if (records.length === 0) {
    addEmptyState(list, "No community reviews to comment on yet.");
    addEmptyState(recent, "Your newest community reviews will show up here.");
    return;
  }
  const groups = new Map();
  for (const record of records) {
    const menuId = record.ramen_menu_id || "";
    if (!groups.has(menuId)) groups.set(menuId, []);
    groups.get(menuId).push(record);
  }
  const sortedGroups = [...groups.entries()].sort(([firstId], [secondId]) => {
    const firstMenu = menuRecords[firstId];
    const secondMenu = menuRecords[secondId];
    if (!firstMenu && secondMenu) return 1;
    if (firstMenu && !secondMenu) return -1;
    return (firstMenu?.name || "Unassigned menu item").localeCompare(secondMenu?.name || "Unassigned menu item");
  });
  list.replaceChildren(...sortedGroups.map(([menuId, menuReviews]) => {
    const group = document.createElement("section");
    group.className = "review-group";
    const heading = document.createElement("div");
    heading.className = "review-group-heading";
    const title = document.createElement("h2");
    title.textContent = menuRecords[menuId]?.name || (menuId ? "Menu item unavailable" : "Unassigned menu item");
    const count = document.createElement("span");
    count.className = "review-group-count";
    count.textContent = `${menuReviews.length} ${menuReviews.length === 1 ? "review" : "reviews"}`;
    const grid = document.createElement("div");
    grid.className = "review-grid";
    grid.replaceChildren(...menuReviews.map(review => createReviewCard(review, false)));
    heading.append(title, count);
    group.append(heading, grid);
    return group;
  }));
  recent.replaceChildren(...records.slice(0, 3).map(review => createReviewCard(review)));
}

function createMenuCard(record) {
  const card = document.createElement("article");
  card.className = "review-card";
  card.append(createImageWrap(record.image, `${record.name || "Ramen"} menu item`));

  const body = document.createElement("div");
  body.className = "review-card-body";
  const title = document.createElement("h3");
  title.textContent = record.name || "Untitled ramen";
  const details = document.createElement("p");
  details.className = "review-byline menu-rating-details";
  const rating = getMenuRating(record.id);
  const reviewCount = getReviewCount(record.id);
  const filledStars = document.createElement("span");
  filledStars.className = "menu-rating-stars-filled";
  filledStars.setAttribute("aria-hidden", "true");
  filledStars.textContent = "★".repeat(Math.round(rating));
  const emptyStars = document.createElement("span");
  emptyStars.className = "menu-rating-stars-empty";
  emptyStars.setAttribute("aria-hidden", "true");
  emptyStars.textContent = "☆".repeat(5 - Math.round(rating));
  const ratingValue = document.createElement("span");
  ratingValue.textContent = rating > 0 ? `${rating.toFixed(1)} / 5` : "No ratings yet";
  const count = document.createTextNode(` · ${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`);
  details.replaceChildren(filledStars, emptyStars, ratingValue, count);
  const price = document.createElement("p");
  price.className = "review-excerpt";
  price.textContent = `Price: $${(Number(record.price) || 0).toFixed(2)}`;
  const actions = document.createElement("div");
  actions.className = "review-card-actions";
  const actionGroup = document.createElement("div");
  actionGroup.className = "card-action-group";
  actionGroup.append(
    createActionButton("Edit", openMenuForEdit, record.id),
    createActionButton("Delete", deleteMenuItem, record.id),
  );
  actions.append(actionGroup);
  body.append(title, details, price, actions);
  card.append(body);
  return card;
}

function renderMenu() {
  const list = document.querySelector("#menu-list");
  const records = recordsInOrder(menuRecords);
  document.querySelector("#menu-count").textContent = String(records.length);

  if (records.length === 0) {
    addEmptyState(list, "No ramen menu items yet. Add the first bowl to your menu.");
    return;
  }
  list.replaceChildren(...records.map(createMenuCard));
}

function createPublicMenuCard(record) {
  const card = document.createElement("article");
  card.className = "review-card public-menu-card";
  card.append(createImageWrap(record.image, `${record.name || "Ramen"} menu item`));

  const body = document.createElement("div");
  body.className = "review-card-body";
  const title = document.createElement("h3");
  title.textContent = record.name || "Untitled ramen";
  const details = document.createElement("p");
  details.className = "review-byline menu-rating-details";
  const rating = getMenuRating(record.id);
  const ratingText = rating > 0 ? `${rating.toFixed(1)} / 5` : "No ratings yet";
  details.textContent = `★ ${ratingText} · ${getReviewCount(record.id)} reviews`;
  const price = document.createElement("p");
  price.className = "review-excerpt";
  price.textContent = `Price: $${(Number(record.price) || 0).toFixed(2)}`;
  const actions = document.createElement("div");
  actions.className = "review-card-actions";
  const reviewButton = document.createElement("button");
  reviewButton.className = "button button-dark button-small";
  reviewButton.type = "button";
  reviewButton.textContent = "Review this dish";
  reviewButton.addEventListener("click", () => openPublicReview(record.id));
  actions.append(reviewButton);
  body.append(title, details, price, actions);
  card.append(body);
  return card;
}

function createPublicReviewCard(record) {
  const card = document.createElement("article");
  card.className = "review-card public-review-card";
  const menuItem = menuRecords[record.ramen_menu_id];
  const imageAlt = record.image
    ? `Review by ${record.reviewer_name || "guest"}`
    : `${menuItem?.name || "Ramen"} menu item`;
  card.append(createImageWrap(record.image || menuItem?.image, imageAlt));
  const body = document.createElement("div");
  body.className = "review-card-body";
  const title = document.createElement("h3");
  title.textContent = record.reviewer_name || "Anonymous reviewer";
  const byline = document.createElement("p");
  byline.className = "review-byline";
  const rating = Number(record.reviewer_rating);
  byline.textContent = `${menuItem?.name || "Ramen dish"} · ${rating > 0 ? `★ ${rating}/5` : "Not rated"}`;
  const excerpt = document.createElement("p");
  excerpt.className = "review-excerpt";
  excerpt.textContent = record.reviewer_content || "";
  body.append(title, byline, excerpt);
  card.append(body);
  return card;
}

function renderPublicMenu() {
  const records = recordsInOrder(menuRecords);
  const selectedMenuId = publicReviewMenuSelect.value;
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.disabled = true;
  placeholder.selected = true;
  placeholder.textContent = records.length ? "Choose a ramen dish" : "No dishes available yet";
  publicReviewMenuSelect.replaceChildren(placeholder, ...records.map(record => {
    const option = document.createElement("option");
    option.value = record.id;
    option.textContent = record.name || "Untitled ramen";
    return option;
  }));
  if (records.some(record => record.id === selectedMenuId)) {
    publicReviewMenuSelect.value = selectedMenuId;
  }
  document.querySelector("#public-review-launch").disabled = records.length === 0;
  if (records.length === 0) {
    addEmptyState(publicMenuList, "The menu is being prepared. Please check back soon.");
    return;
  }
  publicMenuList.replaceChildren(...records.map(createPublicMenuCard));
}

function renderPublicReviews() {
  const records = recordsInOrder(reviewRecords);
  if (records.length === 0) {
    addEmptyState(publicReviewList, "No community reviews yet. Be the first to share a bowl.");
    return;
  }
  publicReviewList.replaceChildren(...records.map(createPublicReviewCard));
}

function renderPublicSite() {
  renderPublicMenu();
  renderPublicReviews();
}

function renderAll() {
  renderMenu();
  renderReviews();
  renderPublicSite();
}

function listenForData() {
  unsubscribeReviews?.();
  unsubscribeMenu?.();
  unsubscribeComments?.();
  unsubscribeReviews = onValue(ref(database, "ramenReviews"), snapshot => {
    reviewRecords = snapshot.val() || {};
    renderAll();
  }, error => showAppMessage(`Could not load community reviews: ${error.message}`));
  unsubscribeMenu = onValue(ref(database, "ramenMenu"), snapshot => {
    menuRecords = snapshot.val() || {};
    renderAll();
  }, error => showAppMessage(`Could not load the ramen menu: ${error.message}`));
  unsubscribeComments = onValue(ref(database, "ramenReviewComments"), snapshot => {
    reviewComments = snapshot.val() || {};
    renderReviews();
  }, error => showAppMessage(`Could not load review comments: ${error.message}`));
}

function listenForPublicData() {
  renderPublicSite();
  unsubscribeReviews?.();
  unsubscribeMenu?.();
  unsubscribeComments?.();
  unsubscribeComments = null;
  unsubscribeReviews = onValue(ref(database, "ramenReviews"), snapshot => {
    reviewRecords = snapshot.val() || {};
    renderPublicSite();
  }, error => showPublicMessage(`Could not load community reviews: ${publicRulesHint(error)}`));
  unsubscribeMenu = onValue(ref(database, "ramenMenu"), snapshot => {
    menuRecords = snapshot.val() || {};
    renderPublicSite();
  }, error => showPublicMessage(`Could not load the ramen menu: ${publicRulesHint(error)}`));
}

function stopListening() {
  unsubscribeReviews?.();
  unsubscribeMenu?.();
  unsubscribeComments?.();
  unsubscribeReviews = null;
  unsubscribeMenu = null;
  unsubscribeComments = null;
  reviewRecords = {};
  menuRecords = {};
  reviewComments = {};
}

function showView(viewName) {
  document.querySelectorAll(".view-panel").forEach(panel => {
    panel.hidden = panel.id !== `${viewName}-view`;
  });
  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle("is-active", button.dataset.view === viewName);
  });
  if (viewName === "reviews") renderReviews();
  if (viewName === "menu") renderMenu();
}

async function postReviewComment(reviewId, input, button) {
  const content = input.value.trim();
  if (!content) {
    showAppMessage("Enter a comment before posting.");
    input.focus();
    return;
  }
  const user = auth?.currentUser;
  if (!user) {
    showAppMessage("Sign in to post a comment.");
    return;
  }
  if (!reviewRecords[reviewId]) {
    showAppMessage("This review is no longer available for comments.");
    return;
  }

  button.disabled = true;
  try {
    const commentRef = push(ref(database, `ramenReviewComments/${reviewId}`));
    if (!commentRef.key) throw new Error("Could not create a comment ID. Please try again.");
    await set(commentRef, {
      id: commentRef.key,
      author: user.email || "Admin",
      content,
      createdAt: Date.now(),
    });
    input.value = "";
    showAppMessage("Comment posted.");
  } catch (error) {
    showAppMessage(`Could not post your comment: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

function resetPublicReviewForm() {
  publicReviewForm.reset();
  setFormMessage(publicReviewFormMessage);
}

function openPublicReview(menuId = "") {
  if (!database) {
    showPublicMessage("The menu is temporarily unavailable.");
    return;
  }
  if (auth?.currentUser) {
    showPublicMessage("Admin accounts cannot submit public reviews.");
    return;
  }
  if (Object.keys(menuRecords).length === 0) {
    showPublicMessage("There are no ramen dishes to review yet.");
    return;
  }
  resetPublicReviewForm();
  publicReviewMenuSelect.value = menuId;
  publicReviewDialog.showModal();
}

publicReviewForm.addEventListener("submit", async event => {
  event.preventDefault();
  setFormMessage(publicReviewFormMessage);
  const submitButton = publicReviewForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    if (!database) throw new Error("The review service is unavailable.");
    if (auth?.currentUser) throw new Error("Admin accounts cannot submit public reviews.");

    const reviewerName = publicReviewForm.elements.reviewer_name.value.trim();
    const reviewerContent = publicReviewForm.elements.reviewer_content.value.trim();
    const menuId = publicReviewMenuSelect.value;
    const reviewerRating = Number(publicReviewForm.elements.reviewer_rating.value);
    if (!reviewerName || !reviewerContent) throw new Error("Enter your name and review.");
    if (!menuRecords[menuId]) throw new Error("Choose a ramen dish from the menu.");
    if (!Number.isInteger(reviewerRating) || reviewerRating < 1 || reviewerRating > 5) {
      throw new Error("Choose a star rating from 1 to 5.");
    }

    const reviewRef = push(ref(database, "ramenReviews"));
    if (!reviewRef.key) throw new Error("Could not create a review ID. Please try again.");
    const timestamp = Date.now();
    await set(reviewRef, {
      id: reviewRef.key,
      reviewer_name: reviewerName,
      reviewer_content: reviewerContent,
      reviewer_rating: reviewerRating,
      ramen_menu_id: menuId,
      image: "",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    publicReviewDialog.close();
    showPublicMessage("Thanks for sharing your ramen review!");
  } catch (error) {
    setFormMessage(publicReviewFormMessage, `Could not post your review: ${publicRulesHint(error)}`);
  } finally {
    submitButton.disabled = false;
  }
});

function resetMenuForm() {
  menuForm.reset();
  editingMenuId = null;
  document.querySelector("#menu-dialog-title").textContent = "Add menu item";
  menuForm.elements.current_reviewer_number.value = "0";
  menuCurrentImage.hidden = true;
  menuCurrentImage.textContent = "";
  setFormMessage(menuFormMessage);
}

function openMenuForEdit(id) {
  const record = menuRecords[id];
  if (!record) return;
  resetMenuForm();
  editingMenuId = id;
  document.querySelector("#menu-dialog-title").textContent = "Edit menu item";
  menuForm.elements.name.value = record.name || "";
  menuForm.elements.rating.value = getMenuRating(id);
  menuForm.elements.price.value = Number(record.price) || 0;
  menuForm.elements.current_reviewer_number.value = String(getReviewCount(id));
  if (record.image) {
    menuCurrentImage.textContent = "An image is saved. Choose a new file to replace it.";
    menuCurrentImage.hidden = false;
  }
  menuDialog.showModal();
}

function filePathFromUrl(downloadUrl) {
  try {
    const url = new URL(downloadUrl);
    const encodedPath = url.pathname.split("/o/")[1];
    return encodedPath ? decodeURIComponent(encodedPath) : null;
  } catch {
    return null;
  }
}

async function uploadImage(file, collection, id) {
  const filename = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const imageRef = storageRef(storage, `${collection}/${id}/${Date.now()}-${filename}`);
  const result = await uploadBytes(imageRef, file, { contentType: file.type });
  return getDownloadURL(result.ref);
}

menuForm.addEventListener("submit", async event => {
  event.preventDefault();
  setFormMessage(menuFormMessage);
  const submitButton = menuForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  let uploadedImagePath = null;
  let menuSaved = false;
  const warnings = [];
  try {
    const name = menuForm.elements.name.value.trim();
    const price = Number(menuForm.elements.price.value);
    const file = menuImageInput.files[0];
    if (!name) throw new Error("Enter a ramen name.");
    if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid non-negative price.");
    if (file && (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      throw new Error("Choose a JPG, PNG, GIF, or WebP image smaller than 5 MB.");
    }

    const existing = editingMenuId ? menuRecords[editingMenuId] : null;
    const id = editingMenuId || push(ref(database, "ramenMenu")).key;
    if (!id) throw new Error("Could not create a menu item ID. Please try again.");
    const timestamp = Date.now();
    let image = existing?.image || "";
    if (file) {
      image = await uploadImage(file, "ramenMenu", id);
      uploadedImagePath = filePathFromUrl(image);
    }

    if (existing) {
      const result = await runTransaction(ref(database, `ramenMenu/${id}`), menuItem => {
        if (!menuItem) return;
        const ratings = getMenuRatings(id);
        const ratingTotal = ratings.reduce((total, rating) => total + rating, 0);
        const ratingCount = ratings.length;
        return {
          ...menuItem,
          name,
          image,
          price,
          rating_total: ratingTotal,
          rating_count: ratingCount,
          rating: ratingCount ? Math.round((ratingTotal / ratingCount) * 10) / 10 : 0,
          current_reviewer_number: getReviewCount(id),
          updatedAt: timestamp,
        };
      });
      if (!result.committed) throw new Error("This menu item no longer exists.");
    } else {
      await set(ref(database, `ramenMenu/${id}`), {
        id,
        name,
        image,
        rating: 0,
        rating_total: 0,
        rating_count: 0,
        current_reviewer_number: 0,
        price,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
    menuSaved = true;

    if (file && existing?.image) {
      const oldPath = filePathFromUrl(existing.image);
      if (oldPath) {
        try {
          await deleteObject(storageRef(storage, oldPath));
        } catch (error) {
          warnings.push(`The previous image could not be removed: ${error.message}`);
        }
      }
    }
    menuDialog.close();
    resetMenuForm();
    showAppMessage(warnings.length
      ? warnings.join(" ")
      : existing ? "Ramen menu item updated." : "Ramen menu item added.");
  } catch (error) {
    let message = error.message || "Could not save this menu item.";
    if (uploadedImagePath && !menuSaved) {
      try {
        await deleteObject(storageRef(storage, uploadedImagePath));
      } catch (cleanupError) {
        message += ` The uploaded image also could not be removed: ${cleanupError.message}`;
      }
    }
    setFormMessage(menuFormMessage, message);
  } finally {
    submitButton.disabled = false;
  }
});

async function deleteReview(id) {
  const record = reviewRecords[id];
  if (!record || !window.confirm(`Delete the review by "${record.reviewer_name}"? This cannot be undone.`)) return;
  try {
    await remove(ref(database, `ramenReviews/${id}`));
    const warnings = [];
    try {
      await remove(ref(database, `ramenReviewComments/${id}`));
    } catch (error) {
      warnings.push(`The review was deleted, but its comments could not be removed: ${error.message}`);
    }
    if (record.image) {
      const path = filePathFromUrl(record.image);
      if (path) {
        try {
          await deleteObject(storageRef(storage, path));
        } catch (error) {
          warnings.push(`The review was deleted, but its image could not be removed from Storage: ${error.message}`);
        }
      }
    }
    showAppMessage(warnings.length ? warnings.join(" ") : "Ramen review deleted.");
  } catch (error) {
    showAppMessage(`Could not delete the review: ${error.message}`);
  }
}

async function deleteMenuItem(id) {
  const menuItem = menuRecords[id];
  if (!menuItem) return;
  const linkedCount = getReviewCount(id);
  if (linkedCount > 0) {
    showAppMessage(`This menu item has ${linkedCount} linked review${linkedCount === 1 ? "" : "s"}. Reassign or delete those reviews first.`);
    return;
  }
  if (!window.confirm(`Delete "${menuItem.name}" from the menu? This cannot be undone.`)) return;
  try {
    await remove(ref(database, `ramenMenu/${id}`));
    if (menuItem.image) {
      const path = filePathFromUrl(menuItem.image);
      if (path) {
        try {
          await deleteObject(storageRef(storage, path));
        } catch (error) {
          showAppMessage(`Menu item deleted, but its image could not be removed from Storage: ${error.message}`);
          return;
        }
      }
    }
    showAppMessage("Ramen menu item deleted.");
  } catch (error) {
    showAppMessage(`Could not delete the menu item: ${error.message}`);
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  setFormMessage(loginMessage);
  const submitButton = loginForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    await signInWithEmailAndPassword(auth, loginForm.elements.email.value.trim(), loginForm.elements.password.value);
  } catch (error) {
    const message = error.code === "auth/invalid-credential"
      ? "Email or password is incorrect."
      : error.message;
    setFormMessage(loginMessage, message);
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#signout-button").addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    showAppMessage(`Could not sign out: ${error.message}`);
  }
});

document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => showView(button.dataset.view));
});
document.querySelector("#admin-login-button").addEventListener("click", () => {
  adminLoginOpen = true;
  publicScreen.hidden = true;
  loginScreen.hidden = false;
});
document.querySelector("#back-to-public-button").addEventListener("click", () => {
  adminLoginOpen = false;
  loginScreen.hidden = true;
  publicScreen.hidden = false;
});
document.querySelector("#public-review-launch").addEventListener("click", () => openPublicReview());
document.querySelector("#add-menu-button").addEventListener("click", () => {
  resetMenuForm();
  menuDialog.showModal();
});
document.querySelectorAll("[data-close-dialog]").forEach(button => {
  button.addEventListener("click", () => button.closest("dialog").close());
});
publicReviewDialog.addEventListener("close", resetPublicReviewForm);
menuDialog.addEventListener("close", resetMenuForm);

if (auth) {
  const loginSubmitButton = loginForm.querySelector('button[type="submit"]');
  loginSubmitButton.disabled = true;
  try {
    await setPersistence(auth, inMemoryPersistence);
    await signOut(auth);
    onAuthStateChanged(auth, user => {
      if (user) {
        adminLoginOpen = false;
        publicScreen.hidden = true;
        loginScreen.hidden = true;
        appScreen.hidden = false;
        document.querySelector("#account-email").textContent = user.email || "Signed in";
        setFormMessage(loginMessage);
        listenForData();
      } else {
        stopListening();
        loginForm.reset();
        showView("overview");
        appScreen.hidden = true;
        loginScreen.hidden = !adminLoginOpen;
        publicScreen.hidden = adminLoginOpen;
        listenForPublicData();
      }
    });
    loginSubmitButton.disabled = false;
  } catch (error) {
    setFormMessage(loginMessage, `Could not reset admin sign-in: ${error.message}`);
    showPublicMessage(`Could not reset admin sign-in: ${error.message}`);
    listenForPublicData();
  }
} else {
  loginForm.querySelector('button[type="submit"]').disabled = true;
  setFormMessage(loginMessage, "Add your Firebase project settings to app.js to enable sign-in.");
  showPublicMessage("Configure Firebase to browse the menu and reviews.");
}
