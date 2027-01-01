<!-- ============================================================
  App.vue — The root component. It is the "page switcher".

  Not logged in → the public website: top menu, home banner,
                  welcome block with the login card, about,
                  programs, events, news and contact — in English
                  or Nepali.
  Logged in     → Dashboard (Members for a super admin, Profile).

  Who is logged in is stored in the Pinia auth store
  (stores/auth.ts), so App.vue simply reads `auth.user`.
============================================================ -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useAuthStore } from "./stores/auth";
import feathers, { SERVER_URL, type Banner, type Post } from "./feathers";
import { sanitizeRichText } from "./richtext";
import { formatDate, language, setLanguage, text } from "./i18n";
import Login from "./components/Login.vue";
import Dashboard from "./components/Dashboard.vue";

// One source of truth for the whole auth state.
const auth = useAuthStore();

// Mobile menu open or closed.
const menuOpen = ref(false);
function closeMenu(): void {
  menuOpen.value = false;
}

// ---- Members joined so far (home page banner) ----
// Public approved-members count; hidden if it cannot be loaded.
const memberCount = ref<number | null>(null);
const todayLabel = computed(() => formatDate(new Date()));
const memberCountLabel = computed(() =>
  memberCount.value === null ? "" : text.value.membersJoined(memberCount.value, todayLabel.value),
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
      query: { $limit: POSTS_PAGE_SIZE, $skip: (postsPage.value - 1) * POSTS_PAGE_SIZE, showOnHome: 1 },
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
  const body = banner.value?.message ?? "";
  return body.length > 260 || body.split("\n").length > 4;
});

// Dates ("March 30, 2027", "30 March", "30/03/2027", "2027-03-30",
// "March 2027") and titles (Mr, Mrs, Ms, Miss) written in a banner are
// highlighted in the banner and its modal.
const MONTH_NAMES =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const DATE_PATTERN = new RegExp(
  [
    "\\b\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}\\b",
    "\\b\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}\\b",
    `\\b${MONTH_NAMES}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b`,
    `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_NAMES}\\.?(?:,?\\s+\\d{4})?\\b`,
    `\\b${MONTH_NAMES}\\.?\\s+\\d{4}\\b`,
    "\\b(?:Miss|Mrs|Ms|Mr)\\.?",
  ].join("|"),
  "gi",
);

function highlightBannerText(value: string): string {
  const escaped = value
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

const postDate = (value: string): string => formatDate(value);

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
    <!-- Not logged in: the public website -->
    <div v-if="!auth.isAuthenticated" class="page">
      <!-- Top menu: brand, main links and language switch -->
      <header class="topbar">
        <div class="topbar-inner">
          <a class="brand" href="#home" @click="closeMenu">
            <span class="brand-mark" aria-hidden="true">+</span>
            <span class="brand-name">{{ text.brand }}</span>
          </a>

          <button
            type="button"
            class="menu-toggle"
            :aria-expanded="menuOpen"
            :aria-label="text.menu"
            @click="menuOpen = !menuOpen"
          >
            <span></span><span></span><span></span>
          </button>

          <nav class="main-nav" :class="{ open: menuOpen }" :aria-label="text.menu">
            <a href="#home" @click="closeMenu">{{ text.nav.home }}</a>
            <a href="#about" @click="closeMenu">{{ text.nav.about }}</a>
            <a href="#programs" @click="closeMenu">{{ text.nav.programs }}</a>
            <a href="#event" @click="closeMenu">{{ text.nav.event }}</a>
            <a href="#news" @click="closeMenu">{{ text.nav.news }}</a>
            <a href="#contact" @click="closeMenu">{{ text.nav.contact }}</a>
            <div class="lang-switch" role="group" aria-label="Language">
              <button
                type="button"
                :class="{ active: language === 'en' }"
                :aria-pressed="language === 'en'"
                @click="setLanguage('en')"
              >
                {{ text.langEn }}
              </button>
              <button
                type="button"
                :class="{ active: language === 'ne' }"
                :aria-pressed="language === 'ne'"
                @click="setLanguage('ne')"
              >
                {{ text.langNe }}
              </button>
            </div>
          </nav>
        </div>
      </header>

      <!-- The banner at its natural ratio, so the whole image shows -->
      <header id="home" class="hero" :aria-label="text.brand"></header>

      <!-- Full banner in a modal when See more is clicked -->
      <div
        v-if="bannerModalOpen && bannerVisible && banner"
        class="modal-overlay"
        role="dialog"
        aria-modal="true"
        :aria-label="text.bannerDetails"
        @click.self="closeBannerModal"
      >
        <div class="banner-modal">
          <button type="button" class="modal-close" :aria-label="text.close" @click="closeBannerModal">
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
            <h1>{{ text.tagline }}</h1>
            <p class="welcome-email">
              {{ text.emailLabel }}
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
                {{ text.seeMore }}
              </button>
            </div>
          </div>
          <div class="login-float">
            <Login />
          </div>
        </div>

        <!-- About -->
        <section id="about" class="card intro about">
          <div class="section-head">
            <span class="section-tag">{{ text.nav.about }}</span>
            <h2>{{ text.about.heading }}</h2>
          </div>
          <p class="lead">
            <strong class="hl-red">{{ text.about.heading }}</strong> —
            {{ text.about.lead }}
          </p>
          <p class="about-quote">
            <strong class="hl-green">{{ text.about.missionTitle }}:</strong>
            {{ text.about.mission }}
          </p>
          <div class="pillar-grid">
            <div class="pillar" v-for="pillar in text.about.pillars" :key="pillar.title">
              <h3>{{ pillar.title }}</h3>
              <p>{{ pillar.text }}</p>
            </div>
          </div>
          <p>{{ text.about.p2 }}</p>
        </section>

        <!-- Programs -->
        <section id="programs" class="section">
          <div class="posts-head">
            <h2>{{ text.programs.heading }}</h2>
            <span class="posts-sub">{{ text.programs.sub }}</span>
          </div>
          <div class="program-grid">
            <article class="card program-card" v-for="item in text.programs.items" :key="item.title">
              <h3>{{ item.title }}</h3>
              <p>{{ item.text }}</p>
            </article>
          </div>
        </section>

        <!-- Event -->
        <section id="event" class="card event">
          <div class="event-head">
            <span class="event-date">{{ text.event.date }}</span>
            <h2>{{ text.event.title }}</h2>
          </div>
          <p class="event-overview">
            <strong>{{ text.event.overviewTitle }}</strong><br />
            {{ text.event.overview }}
          </p>
          <div class="two-col">
            <div>
              <h3>{{ text.event.activitiesTitle }}</h3>
              <ul class="check-list">
                <li v-for="item in text.event.activities" :key="item.title">
                  <strong>{{ item.title }}</strong> {{ item.text }}
                </li>
              </ul>
            </div>
            <div>
              <h3>{{ text.event.goalsTitle }}</h3>
              <ul class="check-list">
                <li v-for="item in text.event.goals" :key="item.title">
                  <strong>{{ item.title }}</strong> {{ item.text }}
                </li>
              </ul>
            </div>
          </div>
        </section>

        <!-- News -->
        <section id="news" class="posts-section">
          <div class="posts-head">
            <h2>{{ text.news.heading }}</h2>
            <span class="posts-sub">{{ text.news.sub }}</span>
          </div>
          <p class="empty-news" v-if="!posts.length">{{ text.news.empty }}</p>
          <div class="post-grid" v-if="posts.length">
            <article class="card post-card" v-for="p in posts" :key="p._id">
              <p class="post-meta">
                {{ postDate(p.createdAt) }}<span v-if="p.authorName"> — {{ text.news.by }} {{ p.authorName }}</span>
              </p>
              <h3>{{ p.title }}</h3>
              <div class="post-body" v-html="sanitizeRichText(p.body)"></div>
            </article>
          </div>
          <nav class="posts-pager" v-if="postsTotalPages > 1" :aria-label="text.news.heading">
            <button :disabled="postsPage === 1" @click="goPostsPage(postsPage - 1)">
              ← {{ text.news.prev }}
            </button>
            <span>{{ text.news.pageOf(postsPage, postsTotalPages) }}</span>
            <button :disabled="postsPage === postsTotalPages" @click="goPostsPage(postsPage + 1)">
              {{ text.news.next }} →
            </button>
          </nav>
        </section>

        <!-- Contact -->
        <section id="contact" class="contact-section">
          <div class="section-head">
            <span class="section-tag">{{ text.nav.contact }}</span>
            <h2>{{ text.contact.heading }}</h2>
          </div>
          <p class="contact-lead">{{ text.contact.text }}</p>
          <div class="contact-grid">
            <div class="card contact-card">
              <h3>{{ text.contact.emailTitle }}</h3>
              <p>
                <a href="mailto:nepal.bipolar.foundation@gmail.com">nepal.bipolar.foundation@gmail.com</a>
              </p>
            </div>
            <div class="card contact-card">
              <h3>{{ text.contact.locationTitle }}</h3>
              <p>{{ text.contact.location }}</p>
            </div>
            <div class="card contact-card">
              <h3>{{ text.contact.volunteerTitle }}</h3>
              <p>{{ text.contact.volunteer }}</p>
            </div>
          </div>
        </section>

        <footer class="site-footer">
          <p><strong>{{ text.brand }}</strong> — {{ text.footer.tagline }}</p>
          <p><a href="mailto:nepal.bipolar.foundation@gmail.com">nepal.bipolar.foundation@gmail.com</a></p>
          <p class="footer-copy">© {{ new Date().getFullYear() }} {{ text.footer.rights }}</p>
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
  scroll-padding-top: 84px;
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

/* ---------- Top menu ---------- */
.topbar {
  position: sticky;
  top: 0;
  z-index: 900;
  background: rgba(255, 255, 255, 0.96);
  border-bottom: 1px solid #dcebe0;
  box-shadow: 0 2px 12px rgba(23, 61, 36, 0.06);
  backdrop-filter: blur(8px);
}
.topbar-inner {
  width: min(1320px, calc(100% - 2.5rem));
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 1rem;
  min-height: 68px;
  position: relative;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  text-decoration: none;
  color: #173d24;
  font-weight: 800;
  font-size: 1.02rem;
  letter-spacing: 0.01em;
  flex-shrink: 0;
}
.brand-mark {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #1d7a3a;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1.35rem;
  font-weight: 800;
  line-height: 1;
  padding-bottom: 2px;
}
.main-nav {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.2rem;
}
.main-nav > a {
  position: relative;
  padding: 0.45rem 0.7rem;
  color: #2f4034;
  text-decoration: none;
  font-size: 0.93rem;
  font-weight: 600;
  border-radius: 8px;
  transition: background 0.15s, color 0.15s;
}
.main-nav > a:hover {
  background: #e8f3ec;
  color: #1d7a3a;
}
.lang-switch {
  display: inline-flex;
  margin-left: 0.5rem;
  padding: 3px;
  border-radius: 999px;
  background: #eef4ef;
  border: 1px solid #d6e6da;
}
.lang-switch button {
  border: none;
  background: none;
  padding: 0.28rem 0.7rem;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 700;
  color: #5a6c60;
  cursor: pointer;
}
.lang-switch button.active {
  background: #1d7a3a;
  color: #fff;
}
.menu-toggle {
  display: none;
  margin-left: auto;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  width: 40px;
  height: 40px;
  padding: 8px;
  border: 1px solid #d6e6da;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}
.menu-toggle span {
  display: block;
  height: 2px;
  width: 100%;
  background: #1d7a3a;
  border-radius: 2px;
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
  width: min(1320px, calc(100% - 2.5rem));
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
.section {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}
.section-head {
  margin-bottom: 0.8rem;
}
.section-tag {
  display: inline-block;
  padding: 0.2rem 0.7rem;
  border-radius: 999px;
  background: #e8f3ec;
  color: #1d7a3a;
  font-size: 0.75rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.section-head h2 {
  margin: 0.45rem 0 0;
  font-size: 1.55rem;
  color: #173d24;
}

/* About */
.intro .lead {
  margin: 0 0 1rem;
  font-size: 1.05rem;
  color: #3c4c41;
}
.about-quote {
  margin: 0 0 1.3rem;
  padding: 1rem 1.2rem;
  border-radius: 12px;
  background: #f2f8f4;
  border-left: 5px solid #1d7a3a;
  color: #2f4034;
}
.pillar-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
  margin-bottom: 1.3rem;
}
.pillar {
  padding: 1rem 1.1rem;
  border-radius: 12px;
  border: 1px solid #e3ece5;
  background: #fbfdfb;
}
.pillar h3 {
  margin: 0 0 0.3rem;
  color: #1d7a3a;
  font-size: 1rem;
}
.pillar p {
  margin: 0;
  font-size: 0.9rem;
  color: #4a5a4f;
}
.intro > p:last-child {
  margin: 0;
  color: #3c4c41;
}
.hl-red { color: #b30d28; }
.hl-green { color: #1d7a3a; }

/* Programs */
.program-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}
.program-card {
  padding: 1.3rem 1.4rem;
}
.program-card h3 {
  margin: 0 0 0.45rem;
  color: #173d24;
  font-size: 1.05rem;
}
.program-card p {
  margin: 0;
  color: #4a5a4f;
  font-size: 0.92rem;
}

/* Event */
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
.empty-news {
  margin: 0;
  padding: 1.2rem 1.4rem;
  border-radius: 12px;
  border: 1px dashed #cfe3d2;
  color: #6b7a70;
  background: #fbfdfb;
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

/* Contact */
.contact-section {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.contact-lead {
  margin: 0 0 0.8rem;
  color: #3c4c41;
  max-width: 760px;
}
.contact-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}
.contact-card {
  padding: 1.3rem 1.4rem;
}
.contact-card h3 {
  margin: 0 0 0.4rem;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #1d7a3a;
}
.contact-card p {
  margin: 0;
  color: #3c4c41;
  overflow-wrap: anywhere;
}
.contact-card a {
  color: #14509c;
  font-weight: 600;
  text-decoration: none;
}
.contact-card a:hover {
  text-decoration: underline;
}

/* ---------- Footer ---------- */
.site-footer {
  text-align: center;
  color: #6b7a70;
  font-size: 0.9rem;
  padding: 0.5rem 0 1rem;
  border-top: 1px solid #dcebe0;
  margin-top: 0.5rem;
  padding-top: 1.4rem;
}
.site-footer p { margin: 0.2rem 0; }
.site-footer a { color: #14509c; text-decoration: none; }
.site-footer a:hover { text-decoration: underline; }
.footer-copy {
  font-size: 0.82rem;
  color: #8a988f;
}

/* ---------- Responsive ---------- */
@media (max-width: 1080px) {
  .program-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .main-nav > a {
    padding: 0.45rem 0.5rem;
    font-size: 0.88rem;
  }
}
@media (max-width: 960px) {
  .menu-toggle {
    display: inline-flex;
  }
  .main-nav {
    display: none;
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    flex-direction: column;
    align-items: stretch;
    gap: 0.15rem;
    padding: 0.7rem;
    background: #fff;
    border: 1px solid #dcebe0;
    border-radius: 0 0 14px 14px;
    box-shadow: 0 12px 28px rgba(23, 61, 36, 0.14);
  }
  .main-nav.open {
    display: flex;
  }
  .main-nav > a {
    padding: 0.65rem 0.8rem;
  }
  .lang-switch {
    margin: 0.5rem 0.3rem 0.2rem;
    align-self: flex-start;
  }
  .pillar-grid,
  .contact-grid {
    grid-template-columns: 1fr;
  }
  .welcome {
    grid-template-columns: 1fr;
    gap: 1.4rem;
    padding-top: 1.4rem;
  }
  .login-float {
    margin-top: 0;
    max-width: 560px;
    width: 100%;
  }
  .card {
    padding: 1.4rem 1.3rem;
    border-radius: 14px;
  }
  .two-col {
    grid-template-columns: 1fr;
  }
  .event-head h2 {
    font-size: 1.3rem;
  }
}
@media (max-width: 680px) {
  .topbar-inner {
    width: calc(100% - 1.5rem);
    min-height: 60px;
  }
  .brand {
    font-size: 0.94rem;
    gap: 0.45rem;
  }
  .brand-mark {
    width: 28px;
    height: 28px;
    font-size: 1.15rem;
  }
  .container {
    width: calc(100% - 1.5rem);
    gap: 1.1rem;
    padding-bottom: 1.5rem;
  }
  .program-grid {
    grid-template-columns: 1fr;
  }
  .welcome-text h1 {
    font-size: 1.35rem;
  }
  .section-head h2,
  .posts-head h2,
  .event-head h2 {
    font-size: 1.25rem;
  }
  .card {
    padding: 1.15rem 1rem;
  }
  .program-card,
  .contact-card {
    padding: 1.05rem 1rem;
  }
  .post-card h3 {
    font-size: 1.1rem;
  }
  .posts-pager {
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .posts-pager button {
    padding: 0.45rem 0.85rem;
    font-size: 0.85rem;
  }
  .banner-modal {
    padding: 1.3rem 1.15rem;
    max-height: 88vh;
  }
  .event-date {
    font-size: 0.78rem;
    padding: 0.25rem 0.75rem;
  }
  .member-count {
    font-size: 0.78rem;
    padding: 0.3rem 0.65rem;
  }
}
@media (max-width: 420px) {
  .brand-name {
    font-size: 0.86rem;
  }
  .lang-switch {
    width: 100%;
    justify-content: center;
  }
  .lang-switch button {
    flex: 1;
  }
}
</style>
