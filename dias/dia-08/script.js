const feed = document.querySelector("#feed");
const slides = [...document.querySelectorAll(".slide")];
const inboxButton = document.querySelector("#inbox-button");
const notificationBadge = document.querySelector("#notification-badge");
const chatScreen = document.querySelector("#chat-screen");
const chatBack = document.querySelector("#chat-back");
const newMessageButton = document.querySelector("#new-message");
const likeButton = document.querySelector(".like-button");
const saveButton = document.querySelector(".save-button");
const heartBurst = document.querySelector("#heart-burst");
const chatForm = document.querySelector("#chat-form");
const messageInput = document.querySelector("#message-input");
const conversation = document.querySelector("#conversation");
const sharedImage = document.querySelector("#shared-image");
const downloadButton = document.querySelector("#download-button");
const downloadStatus = document.querySelector("#download-status");
const soundToggle = document.querySelector("#sound-toggle");
const followButton = document.querySelector("#follow-button");
const videoAvatar = document.querySelector("#video-avatar");
const videoUsername = document.querySelector("#video-username");
const videoDescription = document.querySelector("#video-description");
const videoSound = document.querySelector("#video-sound");
const likeCount = document.querySelector("#like-count");
const commentButton = document.querySelector("#comment-button");
const commentCount = document.querySelector("#comment-count");
const commentsPanel = document.querySelector("#comments-panel");
const commentsClose = document.querySelector("#comments-close");
const commentsVideo = document.querySelector("#comments-video");
const commentsList = document.querySelector("#comments-list");
const commentForm = document.querySelector("#comment-form");
const commentInput = document.querySelector("#comment-input");

let heartAnimationTimer;
let playbackTimer;
let audioEnabled = true;
let activeVideo = slides[0]?.querySelector(".slide__video") || null;
let activeSlide = slides[0] || null;
const initialComments = [
  [
    { author: "tu persona favorita", text: "JAJAJA sabía que ibas a perder otra vez ✨" },
    { author: "sally", text: "Este vídeo me hace sonreír siempre 🖤" }
  ],
  [
    { author: "jacky", text: "Mi dúo favorito para siempre 🎮" },
    { author: "sally", text: "La mejor partida es la que juego contigo" }
  ],
  [
    { author: "sally", text: "Mi lugar favorito es a tu lado 🌙" },
    { author: "jacky", text: "Y en todos los universos también" }
  ],
  [
    { author: "jacky", text: "Necesitamos este fondo todo el año 🎄" },
    { author: "sally", text: "Navidad contigo es mi favorita" }
  ]
];
const slideStates = new Map(slides.map((slide, index) => [slide, {
  following: false,
  liked: false,
  saved: false,
  likes: Number(slide.dataset.likes),
  commentCount: Number(slide.dataset.commentCount),
  comments: initialComments[index].map((comment) => ({ ...comment }))
}]));

function formatCount(count) {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(count);
}

function renderComments() {
  const state = slideStates.get(activeSlide);
  commentsList.replaceChildren();
  state.comments.forEach((comment) => {
    const item = document.createElement("article");
    item.className = "comment-item";
    const avatar = document.createElement("span");
    avatar.className = "comment-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = comment.author.charAt(0).toUpperCase();
    const content = document.createElement("div");
    const author = document.createElement("strong");
    author.textContent = comment.author;
    const text = document.createElement("p");
    text.textContent = comment.text;
    content.append(author, text);
    item.append(avatar, content);
    commentsList.append(item);
  });
}

function renderSlide(slide) {
  const state = slideStates.get(slide);
  if (!state) return;
  activeSlide = slide;
  videoAvatar.src = slide.dataset.avatar;
  videoUsername.textContent = `@${slide.dataset.username}`;
  videoDescription.textContent = slide.dataset.caption;
  videoSound.textContent = slide.dataset.sound;
  followButton.classList.toggle("is-following", state.following);
  followButton.setAttribute("aria-pressed", String(state.following));
  followButton.setAttribute("aria-label", `${state.following ? "Dejar de seguir" : "Seguir"} a @${slide.dataset.username}`);
  followButton.querySelector(".follow-plus").textContent = state.following ? "✓" : "+";
  const video = slide.querySelector(".slide__video");
  slide.classList.toggle("is-paused", Boolean(video && !video.hidden && video.paused && !chatScreen.classList.contains("is-open")));
  likeButton.classList.toggle("is-liked", state.liked);
  likeButton.setAttribute("aria-pressed", String(state.liked));
  likeButton.setAttribute("aria-label", state.liked ? "Quitar Me gusta" : "Me gusta");
  likeCount.textContent = formatCount(state.likes);
  saveButton.classList.toggle("is-saved", state.saved);
  saveButton.setAttribute("aria-pressed", String(state.saved));
  commentCount.textContent = formatCount(state.commentCount);
  commentButton.setAttribute("aria-label", `Ver comentarios (${state.commentCount})`);
  if (commentsPanel.classList.contains("is-open")) {
    commentsVideo.textContent = `Vídeo de @${slide.dataset.username}`;
    renderComments();
  }
}

function setActiveAudio(video) {
  activeVideo = video || null;
  slides.forEach((slide) => {
    const slideVideo = slide.querySelector(".slide__video");
    if (!slideVideo) return;
    if (slideVideo === activeVideo) {
      slideVideo.muted = !audioEnabled;
      slideVideo.volume = 1;
    } else {
      slideVideo.muted = true;
    }
  });

  if (soundToggle) {
    soundToggle.setAttribute("aria-pressed", String(audioEnabled));
    soundToggle.setAttribute("aria-label", audioEnabled ? "Silenciar sonido" : "Activar sonido");
  }
}

slides.forEach((slide) => {
  const video = slide.querySelector(".slide__video");
  if (video) video.muted = true;
});
setActiveAudio(activeVideo);

function showFallback(slide) {
  const video = slide.querySelector(".slide__video");
  const image = slide.querySelector(".slide__image");
  if (!video || !image) return;
  video.pause();
  video.hidden = true;
  image.hidden = false;
}

slides.forEach((slide) => {
  const video = slide.querySelector(".slide__video");
  if (video) {
    video.addEventListener("error", () => showFallback(slide));
    video.addEventListener("play", () => slide.classList.remove("is-paused"));
    video.addEventListener("pause", () => {
      if (slide === activeSlide && !chatScreen.classList.contains("is-open")) slide.classList.add("is-paused");
      else slide.classList.remove("is-paused");
    });
  }
  slide.addEventListener("click", (event) => {
    if (event.target.closest("button, a") || chatScreen.classList.contains("is-open")) return;
    if (event.detail > 1) {
      window.clearTimeout(playbackTimer);
      return;
    }
    window.clearTimeout(playbackTimer);
    playbackTimer = window.setTimeout(() => {
      if (video.hidden) slide.classList.toggle("is-paused");
      else if (video.paused) video.play().catch(() => {});
      else video.pause();
    }, 260);
  });
});

const slideObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    renderSlide(entry.target);
    slides.forEach((slide) => {
      const video = slide.querySelector(".slide__video");
      if (!video || video.hidden) return;
      if (slide === entry.target) {
        setActiveAudio(video);
        video.play().catch(() => {});
      } else {
        video.pause();
        video.muted = true;
      }
    });
  });
}, { root: feed, threshold: 0.65 });

slides.forEach((slide) => slideObserver.observe(slide));

function resumeActiveAudio() {
  if (!audioEnabled || !activeVideo || activeVideo.hidden) return;
  setActiveAudio(activeVideo);
  activeVideo.play().catch(() => {});
}

document.addEventListener("pointerdown", resumeActiveAudio, { once: true });
document.addEventListener("keydown", resumeActiveAudio, { once: true });

soundToggle?.addEventListener("click", (event) => {
  event.stopPropagation();
  audioEnabled = !audioEnabled;
  setActiveAudio(activeVideo);
  if (audioEnabled && activeVideo?.paused) activeVideo.play().catch(() => {});
});

function setLiked(liked, animate) {
  const state = slideStates.get(activeSlide);
  if (state.liked === liked) {
    if (animate) {
      heartBurst.classList.remove("is-visible");
      void heartBurst.offsetWidth;
      heartBurst.classList.add("is-visible");
      window.clearTimeout(heartAnimationTimer);
      heartAnimationTimer = window.setTimeout(() => heartBurst.classList.remove("is-visible"), 850);
    }
    return;
  }
  state.liked = liked;
  state.likes += liked ? 1 : -1;
  likeButton.classList.toggle("is-liked", liked);
  likeButton.setAttribute("aria-pressed", String(liked));
  likeButton.setAttribute("aria-label", liked ? "Quitar Me gusta" : "Me gusta");
  likeCount.textContent = formatCount(state.likes);
  if (!animate) return;
  heartBurst.classList.remove("is-visible");
  void heartBurst.offsetWidth;
  heartBurst.classList.add("is-visible");
  window.clearTimeout(heartAnimationTimer);
  heartAnimationTimer = window.setTimeout(() => heartBurst.classList.remove("is-visible"), 850);
}

likeButton.addEventListener("click", () => {
  setLiked(!likeButton.classList.contains("is-liked"), false);
});

followButton.addEventListener("click", () => {
  const state = slideStates.get(activeSlide);
  state.following = !state.following;
  renderSlide(activeSlide);
});

feed.addEventListener("dblclick", (event) => {
  if (event.target.closest("button, a")) return;
  window.clearTimeout(playbackTimer);
  setLiked(true, true);
});

saveButton.addEventListener("click", () => {
  const state = slideStates.get(activeSlide);
  state.saved = !state.saved;
  saveButton.classList.toggle("is-saved", state.saved);
  saveButton.setAttribute("aria-pressed", String(state.saved));
});

function openComments() {
  commentsVideo.textContent = `Vídeo de @${activeSlide.dataset.username}`;
  renderComments();
  commentsPanel.classList.add("is-open");
  commentsPanel.setAttribute("aria-hidden", "false");
  commentInput.focus();
}

function closeComments() {
  commentsPanel.classList.remove("is-open");
  commentsPanel.setAttribute("aria-hidden", "true");
  commentButton.focus();
}

commentButton.addEventListener("click", openComments);
commentsClose.addEventListener("click", closeComments);

commentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = commentInput.value.trim();
  if (!text) return;
  const state = slideStates.get(activeSlide);
  state.comments.push({ author: "tú", text });
  state.commentCount += 1;
  commentCount.textContent = formatCount(state.commentCount);
  commentButton.setAttribute("aria-label", `Ver comentarios (${state.commentCount})`);
  commentInput.value = "";
  renderComments();
  commentsList.scrollTop = commentsList.scrollHeight;
});

function openChat() {
  if (commentsPanel.classList.contains("is-open")) closeComments();
  chatScreen.classList.add("is-open");
  chatScreen.setAttribute("aria-hidden", "false");
  notificationBadge.hidden = true;
  inboxButton.setAttribute("aria-label", "Bandeja");
  newMessageButton.hidden = true;
  slides.forEach((slide) => {
    const video = slide.querySelector(".slide__video");
    if (video) {
      video.pause();
      video.muted = true;
    }
  });
  chatBack.focus();
}

function closeChat() {
  chatScreen.classList.remove("is-open");
  chatScreen.setAttribute("aria-hidden", "true");
  newMessageButton.hidden = false;
  setActiveAudio(activeVideo);
  if (activeVideo && !activeVideo.hidden) activeVideo.play().catch(() => {});
  inboxButton.focus();
}

inboxButton.addEventListener("click", openChat);
newMessageButton.addEventListener("click", openChat);
chatBack.addEventListener("click", closeChat);

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (commentsPanel.classList.contains("is-open")) closeComments();
  else if (chatScreen.classList.contains("is-open")) closeChat();
});

sharedImage.addEventListener("error", () => {
  const fallback = sharedImage.dataset.fallback;
  if (fallback && sharedImage.src !== new URL(fallback, window.location.href).href) {
    sharedImage.src = fallback;
    downloadButton.href = fallback;
  }
});

downloadButton.addEventListener("click", async (event) => {
  event.preventDefault();
  const imageUrl = sharedImage.currentSrc || downloadButton.href;
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) throw new Error(`Descarga no disponible (${response.status})`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "fondo-tiktok.jpg";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    downloadStatus.textContent = "Fondo descargado.";
  } catch (error) {
    downloadStatus.textContent = "No se pudo preparar la descarga; se abrirá el archivo para guardarlo.";
    const fallbackLink = document.createElement("a");
    fallbackLink.href = imageUrl;
    fallbackLink.download = "fondo-tiktok.jpg";
    fallbackLink.target = "_blank";
    fallbackLink.rel = "noopener";
    document.body.append(fallbackLink);
    fallbackLink.click();
    fallbackLink.remove();
  }
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();
  if (!message) return;
  const bubble = document.createElement("div");
  bubble.className = "message-bubble message-bubble--sent";
  bubble.textContent = message;
  conversation.append(bubble);
  messageInput.value = "";
  conversation.scrollTop = conversation.scrollHeight;
});
