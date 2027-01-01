<!-- ============================================================
  App.vue — The root component. It is the "page switcher".
  It decides which screen to show based on login state:

    not logged in → the home page (banner hero, about/event
                    sections, member login)
    logged in     → Dashboard (Members for a super admin, Profile)

  Who is logged in is stored in the Pinia auth store
  (stores/auth.ts), so App.vue simply reads `auth.user`:

    - When it is null, the home page is shown.
    - The moment it is filled in, the Dashboard appears.

  Because the store is reactive, no events are needed to move
  between these screens — they react to the store automatically.
  ============================================================ -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useAuthStore } from "./stores/auth";
import feathers, { SERVER_URL, type Banner, type Post } from "./feathers";
import { sanitizeRichText } from "./richtext";
import Login from "./components/Login.vue";
import Dashboard from "./components/Dashboard.vue";

// One source of truth for the whole auth state.
const auth = useAuthStore();

// ---- Members joined so far (home page banner) ----
// Public approved-members count; hidden if it cannot be loaded.
const memberCount = ref<number | null>(null);
const todayLabel = new Date().toLocaleDateString("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const memberCountLabel = computed(() =>
  memberCount.value === null
    ? ""
    : `${memberCount.value} ${memberCount.value === 1 ? "member has" : "members have"} joined so far (as of ${todayLabel})`,
);

async function loadMemberCount(): Promise<void> {
  try {
    const res = await fetch(`${SERVER_URL}/members/count`);
    if (!res.ok) return;
    const data = (await res.json()) as { count?: unknown };
    if (typeof data.count === "number") memberCount.value = data.count;
  } catch {
    // No count shown — the home page works without it.
  }
}

// ---- Posts (written by the super admin, shown here) ----
// Three at a time, newest first; the section is hidden until the
// first post exists, and hidden again if loading fails.
const POSTS_PAGE_SIZE = 3;
const posts = ref<Post[]>([]);
const postsTotal = ref(0);
const postsPage = ref(1);
const postsTotalPages = computed(() => Math.max(1, Math.ceil(postsTotal.value / POSTS_PAGE_SIZE)));

async function loadPosts(): Promise<void> {
  try {
    const result = await feathers.service("posts").find({
      query: { $limit: POSTS_PAGE_SIZE, $skip: (postsPage.value - 1) * POSTS_PAGE_SIZE },
    });
    posts.value = result.data;
    postsTotal.value = result.total;
    if (postsPage.value > postsTotalPages.value) {
      postsPage.value = postsTotalPages.value;
      await loadPosts();
    }
  } catch {
    posts.value = [];
    postsTotal.value = 0;
  }
}

function goPostsPage(next: number): void {
  postsPage.value = Math.min(postsTotalPages.value, Math.max(1, next));
  void loadPosts();
}

// ---- Home banner (super admin's Banner screen) ----
const banner = ref<Banner | null>(null);
const bannerModalOpen = ref(false);

function closeBannerModal(): void {
  bannerModalOpen.value = false;
}
function onKeydown(e: KeyboardEvent): void {
  if (e.key === "Escape" && bannerModalOpen.value) closeBannerModal();
}
const bannerVisible = computed(
  () =>
    !!banner.value &&
    banner.value.enabled &&
    (banner.value.title.trim().length > 0 || banner.value.message.trim().length > 0),
);
// A long message is clipped with a "See more" button to expand it.
const bannerLong = computed(() => {
  const text = banner.value?.message ?? "";
  return text.length > 260 || text.split("\n").length > 4;
});

// Dates written in a banner ("March 30, 2027", "30 March", "30/03/2027",
// "2027-03-30", "March 2027") are highlighted in the banner and its modal.
const MONTH_NAMES =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const DATE_PATTERN = new RegExp(
  [
    "\\b\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}\\b",
    "\\b\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}\\b",
    `\\b${MONTH_NAMES}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b`,
    `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_NAMES}\\.?(?:,?\\s+\\d{4})?\\b`,
    `\\b${MONTH_NAMES}\\.?\\s+\\d{4}\\b`,
  ].join("|"),
  "gi",
);

function highlightBannerText(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return escaped.replace(DATE_PATTERN, (match) => `<mark class="banner-date">${match}</mark>`);
}

async function loadBanner(): Promise<void> {
  try {
    const rows = await feathers.service("banners").find();
    // Only one banner may be enabled; use the newest one if legacy rows disagree.
    banner.value = rows.find((b) => b.enabled) ?? null;
  } catch {
    banner.value = null;
  }
}

const postDate = (value: string): string =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

// ---- On app start ----
// A link from the email carries ?signin=<token>: trade it for a session,
// then take the token out of the address bar. Otherwise restore a saved
// session: the store validates any saved JWT and fills `auth.user` (or not).
onMounted(async () => {
  const token = new URLSearchParams(window.location.search).get("signin");
  if (token) {
    window.history.replaceState(null, "", window.location.pathname);
    await auth.completeSignIn(token);
  }
  await auth.restore();
  await loadMemberCount();
  await loadPosts();
  await loadBanner();
  window.addEventListener("keydown", onKeydown);
});

onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div id="top">
    <!-- Not logged in: the home page -->
    <div v-if="!auth.isAuthenticated" class="page">
      <!-- The banner at its natural ratio, so the whole image shows -->
      <header class="hero" aria-label="Nepal Bipolar Foundation banner"></header>

      <!-- Full banner in a modal when See more is clicked -->
      <div
        v-if="bannerModalOpen && bannerVisible && banner"
        class="modal-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Banner details"
        @click.self="closeBannerModal"
      >
        <div class="banner-modal">
          <button type="button" class="modal-close" aria-label="Close" @click="closeBannerModal">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
            </svg>
          </button>
          <strong v-if="banner.title" v-html="highlightBannerText(banner.title)"></strong>
          <p v-if="banner.message" v-html="highlightBannerText(banner.message)"></p>
        </div>
      </div>

      <main class="container">
        <div class="welcome">
          <div class="welcome-text">
            <h1>Supporting people living with bipolar disorder in Nepal.</h1>
            <p class="welcome-email">
              Email:
              <a href="mailto:nepal.bipolar.foundation@gmail.com">nepal.bipolar.foundation@gmail.com</a>
            </p>
            <span class="member-count" v-if="memberCountLabel">
              <span class="count-dot" aria-hidden="true"></span>{{ memberCountLabel }}
            </span>
            <div class="home-banner" v-if="bannerVisible && banner">
              <strong v-if="banner.title" v-html="highlightBannerText(banner.title)"></strong>
              <p
                v-if="banner.message"
                :class="{ clipped: bannerLong }"
                v-html="highlightBannerText(banner.message)"
              ></p>
              <button
                v-if="bannerLong"
                type="button"
                class="see-more"
                @click="bannerModalOpen = true"
              >
                See more
              </button>
            </div>
          </div>
          <div class="login-float">
            <Login />
          </div>
        </div>
        <section class="card intro">
          <p>
            <strong class="hl-red">Bipolar disorder</strong>, also known as manic depression, is a mental
            <strong class="hl-green">disorder</strong> that causes periods of depression and periods of elevated
            mood. The elevated mood is significant and is known as mania or hypomania, depending on its
            severity, or whether symptoms of psychosis are present.
          </p>
        </section>

        <section class="card event">
          <div class="event-head">
            <span class="event-date">March 30</span>
            <h2>World Bipolar Day Event</h2>
          </div>
          <p class="event-overview">
            <strong>Event Overview</strong><br />
            An annual community wellness drive held every March 30 to raise awareness, offer early diagnosis,
            and support individuals with bipolar disorder, OCD, and other mental health conditions.
          </p>
          <div class="two-col">
            <div>
              <h3>Key Activities</h3>
              <ul class="check-list">
                <li>
                  <strong>Free Diagnostic Screening:</strong> Professional mental health consultations and
                  check-ups for individuals seeking diagnosis or evaluation.
                </li>
                <li>
                  <strong>Free Medicine Distribution:</strong> A complimentary 1-month supply of prescribed
                  psychiatric medication for qualified participants.
                </li>
              </ul>
            </div>
            <div>
              <h3>Event Goals</h3>
              <ul class="check-list">
                <li>
                  <strong>Break Stigma:</strong> Promote open discussion around mental health conditions.
                </li>
                <li>
                  <strong>Increase Access:</strong> Provide free medical care and immediate relief to
                  underserved individuals.
                </li>
                <li>
                  <strong>Ensure Continuity:</strong> Connect patients with long-term care resources after the
                  initial event.
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section class="posts-section" v-if="posts.length">
          <div class="posts-head">
            <h2>News &amp; posts</h2>
            <span class="posts-sub">From the foundation</span>
          </div>
          <div class="post-grid">
            <article class="card post-card" v-for="p in posts" :key="p._id">
              <p class="post-meta">
                {{ postDate(p.createdAt) }}<span v-if="p.authorName"> · by {{ p.authorName }}</span>
              </p>
              <h3>{{ p.title }}</h3>
              <div class="post-body" v-html="sanitizeRichText(p.body)"></div>
            </article>
          </div>
          <nav class="posts-pager" v-if="postsTotalPages > 1" aria-label="Posts pages">
            <button :disabled="postsPage === 1" @click="goPostsPage(postsPage - 1)">‹ Previous</button>
            <span>Page {{ postsPage }} of {{ postsTotalPages }}</span>
            <button :disabled="postsPage === postsTotalPages" @click="goPostsPage(postsPage + 1)">Next ›</button>
          </nav>
        </section>

        <footer class="site-footer">
          <p><strong>Nepal Bipolar Foundation</strong> · Awareness. Support. Hope.</p>
          <p><a href="mailto:nepal.bipolar.foundation@gmail.com">nepal.bipolar.foundation@gmail.com</a></p>
        </footer>
      </main>
    </div>

    <!-- Logged in: the dashboard -->
    <Dashboard v-else />
  </div>
</template>

<!-- Non-scoped styles: applied to all child components too -->
<style>
* {
  box-sizing: border-box;
}
html {
  scroll-behavior: smooth;
}
body {
  font-family:
    system-ui,
    -apple-system,
    "Segoe UI",
    sans-serif;
  margin: 0;
  background: #f4f7f5;
  color: #26332a;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}
</style>

<style scoped>
.page {
  width: 100%;
}

/* ---------- Hero: the banner at its natural ratio (3768×1126),
   so the whole image is seen — nothing cropped ---------- */
.hero {
  width: 100%;
  aspect-ratio: 3768 / 1126;
  background-image: url("/images/banner.png");
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

/* ---------- Welcome: tagline beside the login card,
   directly under the banner ---------- */
.welcome {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 2rem;
  align-items: stretch;
  padding-top: 1.8rem;
}
.welcome-text h1 {
  margin: 0 0 0.5rem;
  font-size: clamp(1.5rem, 3vw, 2rem);
  line-height: 1.3;
  color: #173d24;
}
.welcome-email {
  margin: 0 0 0.9rem;
  font-size: 0.98rem;
  color: #4a5a4f;
  overflow-wrap: anywhere;
}
.welcome-email a {
  color: #14509c;
  text-decoration: none;
  font-weight: 600;
}
.welcome-email a:hover {
  text-decoration: underline;
}
/* No overlap: the banner image stays completely uncovered */
.login-float {
  width: 100%;
  display: flex;
}
.member-count {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.35rem 0.8rem;
  border-radius: 999px;
  background: #e8f3ec;
  color: #1d7a3a;
  font-size: 0.85rem;
  font-weight: 600;
}
.count-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #2e9e57;
  flex-shrink: 0;
}
.home-banner {
  margin-top: 1rem;
  padding: 1rem 1.2rem;
  border-radius: 12px;
  background: #fff;
  border: 1px solid #dcebe0;
  border-left: 6px solid #1d7a3a;
  box-shadow: 0 4px 14px rgba(23, 61, 36, 0.06);
}
.home-banner strong {
  display: block;
  color: #173d24;
  font-size: 1.05rem;
}
.home-banner p {
  margin: 0.35rem 0 0;
  color: #3c4c41;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.home-banner p.clipped {
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.see-more {
  margin-top: 0.4rem;
  padding: 0;
  background: none;
  border: none;
  color: #1d7a3a;
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}
.see-more:hover {
  text-decoration: underline;
}
.home-banner :deep(.banner-date),
.banner-modal :deep(.banner-date) {
  background: #e8f3ec;
  color: #1d7a3a;
  font-weight: 700;
  padding: 0.05rem 0.5rem;
  border: 1.5px solid #2e9e57;
  border-radius: 999px;
}
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(15, 32, 20, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}
.banner-modal {
  position: relative;
  width: min(640px, 100%);
  max-height: 85vh;
  overflow-y: auto;
  background: #fff;
  border-radius: 16px;
  border-left: 6px solid #1d7a3a;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.25);
  padding: 1.6rem 1.8rem;
}
.banner-modal strong {
  display: block;
  color: #173d24;
  font-size: 1.15rem;
  padding-right: 2rem;
}
.banner-modal p {
  margin: 0.6rem 0 0;
  color: #3c4c41;
  white-space: pre-line;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.modal-close {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: #f1f5f2;
  color: #2e5a3b;
  cursor: pointer;
}
.modal-close:hover {
  background: #e2ede5;
}

/* ---------- Content ---------- */
.container {
  width: min(1120px, calc(100% - 2rem));
  margin: 0 auto;
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding-bottom: 2rem;
}
.card {
  background: #fff;
  border: 1px solid #e3ece5;
  border-radius: 18px;
  padding: 1.8rem 2rem;
  box-shadow: 0 8px 24px rgba(23, 61, 36, 0.06);
}
.intro p {
  margin: 0;
  font-size: 1.06rem;
}
.hl-red { color: #b30d28; }
.hl-green { color: #1d7a3a; }

.event-head {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 0.6rem;
}
.event-date {
  padding: 0.3rem 0.9rem;
  border-radius: 999px;
  background: #14509c;
  color: #fff;
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.event-head h2 {
  margin: 0;
  font-size: 1.5rem;
  color: #173d24;
}
.event-overview {
  margin: 0 0 1.4rem;
  color: #3c4c41;
}
.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem 2.5rem;
}
.two-col h3 {
  margin: 0 0 0.7rem;
  font-size: 0.95rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #1d7a3a;
}
.check-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  color: #3c4c41;
}
.check-list li {
  position: relative;
  padding-left: 1.9rem;
}
.check-list li::before {
  content: "✓";
  position: absolute;
  left: 0;
  top: 0.1rem;
  width: 1.35rem;
  height: 1.35rem;
  border-radius: 50%;
  background: #e8f3ec;
  color: #1d7a3a;
  font-size: 0.8rem;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* ---------- Posts ---------- */
.posts-section {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}
.posts-head {
  display: flex;
  align-items: baseline;
  gap: 0.9rem;
  flex-wrap: wrap;
}
.posts-head h2 {
  margin: 0;
  font-size: 1.5rem;
  color: #173d24;
}
.posts-sub {
  color: #6b7a70;
  font-size: 0.92rem;
}
.post-grid {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}
.post-card h3 {
  margin: 0.2rem 0 0.6rem;
  font-size: 1.25rem;
  color: #173d24;
}
.post-meta {
  margin: 0;
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #1d7a3a;
}
.post-body {
  margin: 0;
  color: #3c4c41;
  white-space: pre-line;
}
.post-body :deep(p) { margin: 0.35rem 0; }
.post-body :deep(ul) { margin: 0.35rem 0; padding-left: 1.3rem; }
.post-body :deep(ol) { margin: 0.35rem 0; padding-left: 1.3rem; }
.posts-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  color: #555;
  font-size: 0.92rem;
}
.posts-pager button {
  padding: 0.5rem 1rem;
  border: 1px solid #cfe3d2;
  border-radius: 999px;
  background: #fff;
  color: #1d7a3a;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
}
.posts-pager button:hover:not(:disabled) {
  background: #e8f3ec;
}
.posts-pager button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ---------- Footer ---------- */
.site-footer {
  text-align: center;
  color: #6b7a70;
  font-size: 0.9rem;
  padding: 0.5rem 0 1rem;
}
.site-footer p { margin: 0.2rem 0; }
.site-footer a { color: #14509c; text-decoration: none; }
.site-footer a:hover { text-decoration: underline; }

/* ---------- Small screens ---------- */
@media (max-width: 820px) {
  /* The banner stays at its natural ratio at every width */
  .welcome { grid-template-columns: 1fr; padding-top: 1.4rem; }
  .login-float { margin-top: 0; max-width: 520px; width: 100%; }
  .card { padding: 1.4rem 1.3rem; }
  .two-col { grid-template-columns: 1fr; }
  .event-head h2 { font-size: 1.3rem; }
}
</style>
