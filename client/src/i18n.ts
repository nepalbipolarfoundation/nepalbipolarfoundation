// ============================================================
// i18n.ts — English and Nepali text for the public website.
//
// The language is remembered in localStorage so it survives
// reloads. Components read `text` (computed for the active
// language) and call setLanguage() from the top menu.
// ============================================================

import { computed, ref } from 'vue'

export type Language = 'en' | 'ne'

const STORAGE_KEY = 'nbf-language'

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'ne') return saved
  } catch {
    // Private mode: fall back to English.
  }
  // A Nepali browser starts in Nepali.
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('ne') ? 'ne' : 'en'
}

export const language = ref<Language>(initialLanguage())

export function setLanguage(lang: Language): void {
  language.value = lang
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // Ignore storage failure; the switch still works for this visit.
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lang === 'ne' ? 'ne' : 'en'
}

if (typeof document !== 'undefined') document.documentElement.lang = language.value === 'ne' ? 'ne' : 'en'

const en = {
  brand: 'Nepal Bipolar Foundation',
  brandShort: 'NBF',
  nav: {
    home: 'Home',
    about: 'About',
    programs: 'Programs',
    event: 'Events',
    news: 'News',
    contact: 'Contact',
  },
  langEn: 'English',
  langNe: 'नेपाली',
  menu: 'Menu',
  tagline: 'Supporting people living with bipolar disorder in Nepal.',
  emailLabel: 'Email:',
  membersJoined: (count: number, date: string) =>
    `${count} ${count === 1 ? 'member has' : 'members have'} joined so far (as of ${date})`,
  seeMore: 'See more',
  close: 'Close',
  bannerDetails: 'Banner details',

  about: {
    heading: 'About bipolar disorder',
    lead:
      'Bipolar disorder, also known as manic depression, is a mental disorder that causes periods of depression and periods of elevated mood. The elevated mood is significant and is known as mania or hypomania, depending on its severity, or whether symptoms of psychosis are present.',
    p2:
      'With the right care, medication, counselling and community support, people living with bipolar disorder can lead full, productive and meaningful lives. Stigma and lack of access to treatment remain the biggest barriers in Nepal.',
    missionTitle: 'Our mission',
    mission:
      'To build an informed, compassionate Nepal where every person affected by bipolar disorder receives timely care, dignity and community support.',
    pillars: [
      { title: 'Awareness', text: 'Reduce stigma through open conversation, education and public campaigns.' },
      { title: 'Support', text: 'Walk beside individuals and families with peer groups and counselling.' },
      { title: 'Access', text: 'Connect people to free screening, treatment and long-term care.' },
    ],
  },

  programs: {
    heading: 'What we do',
    sub: 'Programs and services of the foundation',
    items: [
      {
        title: 'Awareness and education',
        text: 'School, college and community sessions that explain bipolar disorder and challenge misconceptions.',
      },
      {
        title: 'Peer support groups',
        text: 'Safe monthly gatherings where people living with bipolar disorder and their families share and support each other.',
      },
      {
        title: 'Free screening and medicine',
        text: 'Free diagnostic consultations and a one-month supply of prescribed psychiatric medicine for qualified participants.',
      },
      {
        title: 'Counselling and guidance',
        text: 'Confidential counselling and practical guidance to help members continue their treatment and daily life.',
      },
      {
        title: 'World Bipolar Day',
        text: 'An annual community wellness drive every March 30 bringing together volunteers, doctors and families.',
      },
      {
        title: 'Membership and community',
        text: 'Register as a member, keep your profile up to date and stay connected with the foundation team.',
      },
    ],
  },

  event: {
    date: 'March 30',
    title: 'World Bipolar Day Event',
    overviewTitle: 'Event Overview',
    overview:
      'An annual community wellness drive held every March 30 to raise awareness, offer early diagnosis, and support individuals with bipolar disorder, OCD, and other mental health conditions.',
    activitiesTitle: 'Key Activities',
    activities: [
      { title: 'Free Diagnostic Screening:', text: 'Professional mental health consultations and check-ups for individuals seeking diagnosis or evaluation.' },
      { title: 'Free Medicine Distribution:', text: 'A complimentary 1-month supply of prescribed psychiatric medication for qualified participants.' },
    ],
    goalsTitle: 'Event Goals',
    goals: [
      { title: 'Break Stigma:', text: 'Promote open discussion around mental health conditions.' },
      { title: 'Increase Access:', text: 'Provide free medical care and immediate relief to underserved individuals.' },
      { title: 'Ensure Continuity:', text: 'Connect patients with long-term care resources after the initial event.' },
    ],
  },

  news: {
    heading: 'News & updates',
    sub: 'From the foundation',
    by: 'By',
    empty: 'No news has been published yet. Check back soon.',
    prev: 'Previous',
    next: 'Next',
    pageOf: (page: number, total: number) => `Page ${page} of ${total}`,
  },

  contact: {
    heading: 'Contact us',
    text:
      'Have a question, want to volunteer, or need support for yourself or a loved one? Write to us — we usually reply within two working days.',
    emailTitle: 'Email',
    locationTitle: 'Location',
    location: 'Kathmandu and across Nepal — support is available by phone and email.',
    volunteerTitle: 'Get involved',
    volunteer: 'Volunteer with events, share your story, or partner with the foundation on a community program.',
  },

  footer: {
    tagline: 'Awareness. Support. Hope.',
    rights: 'Nepal Bipolar Foundation. All rights reserved.',
  },

  login: {
    title: 'Log in',
    email: 'Email',
    placeholder: 'you@example.com',
    sending: 'Sending...',
    button: 'Email me a sign-in link',
    hint: 'New here? Entering your email creates your member account and emails you a sign-in link.',
    failed: 'The link could not be sent. Please try again.',
  },
}

export type Messages = typeof en

const ne: Messages = {
  brand: 'नेपाल बाइपोलर फाउन्डेसन',
  brandShort: 'एनबीएफ',
  nav: {
    home: 'गृहपृष्ठ',
    about: 'हाम्रो बारेमा',
    programs: 'कार्यक्रमहरू',
    event: 'विशेष दिवस',
    news: 'समाचार',
    contact: 'सम्पर्क',
  },
  langEn: 'English',
  langNe: 'नेपाली',
  menu: 'मेनु',
  tagline: 'नेपालमा बाइपोलर विकारसँग बाँचिरहेका व्यक्तिहरूलाई सहयोग।',
  emailLabel: 'इमेल:',
  membersJoined: (count: number, date: string) =>
    `हालसम्म ${count} सदस्य सामेल भएका छन् (${date} सम्म)`,
  seeMore: 'थप पढ्नुहोस्',
  close: 'बन्द गर्नुहोस्',
  bannerDetails: 'ब्यानर विवरण',

  about: {
    heading: 'बाइपोलर विकारको बारेमा',
    lead:
      'बाइपोलर विकार, जसलाई म्यानिक डिप्रेसन पनि भनिन्छ, एउटा मानसिक विकार हो जसले व्यक्तिमा उदासीनता र उत्तेजित मनोदशाका अवधिहरू उत्पन्न गर्छ। उत्तेजित मनोदशा तीव्र हुन सक्छ र त्यसको गम्भीरता तथा मनोविकृति (साइकोसिस) का लक्षण अनुसार यसलाई मेनिया वा हाइपोमेनिया भनिन्छ।',
    p2:
      'सही उपचार, औषधि, परामर्श र सामुदायिक सहयोगका साथ बाइपोलर विकारसँग बाँचिरहेका व्यक्तिहरू पनि पूर्ण, उत्पादनशील र अर्थपूर्ण जीवन जिउन सक्दछन्। नेपालमा लाञ्छना र उपचारमा पहुँचको कमी नै सबैभन्दा ठूलो अवरोध हो।',
    missionTitle: 'हाम्रो लक्ष्य',
    mission:
      'एक सचेत र संवेदनशील नेपाल निर्माण गर्नु, जहाँ बाइपोलर विकारबाट प्रभावित हरेक व्यक्तिलाई समयमै उपचार, सम्मान र सामुदायिक सहयोग प्राप्त होस्।',
    pillars: [
      { title: 'जनचेतना', text: 'खुला संवाद, शिक्षा र सार्वजनिक अभियानमार्फत लाञ्छना कम गर्ने।' },
      { title: 'सहयोग', text: 'सहकर्मी समूह र परामर्शमार्फत व्यक्ति तथा परिवारको साथमा उभिने।' },
      { title: 'पहुँच', text: 'निःशुल्क परीक्षण, उपचार र दीर्घकालीन हेरचाहमा पहुँच पुर्‍याउने।' },
    ],
  },

  programs: {
    heading: 'हामी के गर्छौं',
    sub: 'फाउन्डेसनका कार्यक्रम र सेवाहरू',
    items: [
      {
        title: 'जनचेतना र शिक्षा',
        text: 'विद्यालय, कलेज र समुदायमा बाइपोलर विकारबारे जानकारी दिने र गलत धारणा चिर्ने सत्रहरू।',
      },
      {
        title: 'सहकर्मी सहयोग समूह',
        text: 'बाइपोलर विकारसँग बाँचिरहेका व्यक्ति र परिवार भेटघाट गरी अनुभव साट्ने र एकअर्कालाई सहयोग गर्ने सुरक्षित मासिक भेला।',
      },
      {
        title: 'निःशुल्क परीक्षण र औषधि',
        text: 'योग्य सहभागीहरूका लागि निःशुल्क मानसिक स्वास्थ्य परामर्श र एक महिनाको निर्धारित मनोचिकित्सकीय औषधि।',
      },
      {
        title: 'परामर्श र मार्गदर्शन',
        text: 'गोप्य परामर्श र उपचार जारी राख्न तथा दैनिक जीवन सहज बनाउन व्यावहारिक मार्गदर्शन।',
      },
      {
        title: 'विश्व बाइपोलर दिवस',
        text: 'हरेक वर्ष मार्च ३० मा स्वयंसेवक, चिकित्सक र परिवारलाई एकताबद्ध गर्ने वार्षिक सामुदायिक स्वास्थ्य अभियान।',
      },
      {
        title: 'सदस्यता र समुदाय',
        text: 'सदस्यका रूपमा दर्ता हुनुहोस्, आफ्नो प्रोफाइल अद्यावधिक राख्नुहोस् र फाउन्डेसनसँग जोडिनुहोस्।',
      },
    ],
  },

  event: {
    date: 'मार्च ३०',
    title: 'विश्व बाइपोलर दिवस कार्यक्रम',
    overviewTitle: 'कार्यक्रमको सिंहावलोकन',
    overview:
      'हरेक वर्ष मार्च ३० मा आयोजना हुने वार्षिक सामुदायिक स्वास्थ्य अभियान, जसको उद्देश्य जनचेतना बढाउनु, प्रारम्भिक निदान गर्नु र बाइपोलर विकार, ओसीडी तथा अन्य मानसिक स्वास्थ्य समस्याबाट पीडित व्यक्तिहरूलाई सहयोग गर्नु हो।',
    activitiesTitle: 'मुख्य गतिविधिहरू',
    activities: [
      { title: 'निःशुल्क निदान परीक्षण:', text: 'निदान वा मूल्याङ्कन चाहने व्यक्तिहरूका लागि विशेषज्ञ मानसिक स्वास्थ्य परामर्श र जाँच।' },
      { title: 'निःशुल्क औषधि वितरण:', text: 'योग्य सहभागीहरूका लागि एक महिनाको निर्धारित मनोचिकित्सकीय औषधि निःशुल्क।' },
    ],
    goalsTitle: 'कार्यक्रमका लक्ष्यहरू',
    goals: [
      { title: 'लाञ्छना अन्त्य:', text: 'मानसिक स्वास्थ्य समस्याबारे खुला छलफल प्रोत्साहन गर्ने।' },
      { title: 'पहुँच विस्तार:', text: 'वञ्चित व्यक्तिहरूलाई निःशुल्क उपचार र तत्काल राहत उपलब्ध गराउने।' },
      { title: 'निरन्तरता सुनिश्चित:', text: 'कार्यक्रमपछि बिरामीलाई दीर्घकालीन उपचार सेवासँग जोड्ने।' },
    ],
  },

  news: {
    heading: 'समाचार र अपडेट',
    sub: 'फाउन्डेसनबाट',
    by: 'लेखक:',
    empty: 'अहिलेसम्म कुनै समाचार प्रकाशित भएको छैन। पछि फेरि हेर्नुहोस्।',
    prev: 'अघिल्लो',
    next: 'अर्को',
    pageOf: (page: number, total: number) => `पृष्ठ ${page} / ${total}`,
  },

  contact: {
    heading: 'सम्पर्क गर्नुहोस्',
    text:
      'कुनै प्रश्न छ, स्वयंसेवा गर्न चाहनुहुन्छ, वा आफ्नो वा आफन्तको सहयोग चाहिन्छ? हामीलाई लेख्नुहोस् — हामी सामान्यतया दुई कार्यदिनभित्र जवाफ दिन्छौं।',
    emailTitle: 'इमेल',
    locationTitle: 'स्थान',
    location: 'काठमाडौं तथा नेपालभर — फोन र इमेलमार्फत सहयोग उपलब्ध छ।',
    volunteerTitle: 'सहभागी हुनुहोस्',
    volunteer: 'कार्यक्रममा स्वयंसेवा गर्नुहोस्, आफ्नो कथा साझा गर्नुहोस्, वा सामुदायिक कार्यक्रममा फाउन्डेसनसँग साझेदारी गर्नुहोस्।',
  },

  footer: {
    tagline: 'जनचेतना। सहयोग। आशा।',
    rights: 'नेपाल बाइपोलर फाउन्डेसन। सर्वाधिकार सुरक्षित।',
  },

  login: {
    title: 'लगइन',
    email: 'इमेल',
    placeholder: 'तपाईंको@इमेल.com',
    sending: 'पठाउँदै...',
    button: 'इमेलमा लगइन लिंक पठाउनुहोस्',
    hint: 'नयाँ हुनुहुन्छ? इमेल हाल्नुभएमा तपाईंको सदस्य खाता बन्छ र लगइन लिंक इमेलमा पठाइन्छ।',
    failed: 'लिंक पठाउन सकिएन। कृपया फेरि प्रयास गर्नुहोस्।',
  },
}

const catalogue: Record<Language, Messages> = { en, ne }

export const text = computed(() => catalogue[language.value])

export function formatDate(value: Date | string, lang: Language = language.value): string {
  const date = typeof value === 'string' ? new Date(value) : value
  return date.toLocaleDateString(lang === 'ne' ? 'ne-NP' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
