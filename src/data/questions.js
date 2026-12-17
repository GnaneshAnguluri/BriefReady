// Trilingual question bank: English (en), Hindi Devanagari (hi), Hinglish (hing)

export const QUESTIONS = {
  remaining_assets: {
    id: 'remaining_assets', type: 'single',
    vague: { en: 'Who will supply the remaining assets?', hi: 'बाकी सामग्री कौन देगा?', hing: 'Baaki material kaun dega?' },
    missing: { en: 'Who will provide the text and logo, if needed?', hi: 'ज़रूरत होने पर टेक्स्ट और लोगो कौन देगा?', hing: 'Zarurat padne par text aur logo kaun dega?' },
    options: [
      { id: 'client', en: 'I will provide both', hi: 'मैं दोनों दूँगा', hing: 'Main dono dunga' },
      { id: 'team', en: 'Please prepare both', hi: 'आप दोनों तैयार करें', hing: 'Aap dono banayein' },
      { id: 'na', en: 'Neither is needed', hi: 'दोनों की ज़रूरत नहीं है', hing: 'Dono nahi chahiye' },
    ],
  },
  deadline: {
    id: 'deadline',
    missing: {
      en: 'When do you need this completed?',
      hi: 'आपको यह प्रोजेक्ट कब तक तैयार चाहिए?',
      hing: 'Aapko ye project kab tak ready chahiye?',
    },
    vague: {
      en: 'You mentioned "{quote}". What exact timeline works best?',
      hi: 'आपने "{quote}" कहा। सटीक समयसीमा क्या होगी?',
      hing: 'Aapne "{quote}" bola tha. Exact timeline kya rahegi?',
    },
    type: 'single',
    options: [
      { id: '1w', en: 'Within 1 week', hi: '1 हफ्ते में', hing: '1 hafte mein' },
      { id: '2_4w', en: '2 to 4 weeks', hi: '2 से 4 हफ्ते', hing: '2 se 4 hafte' },
      { id: '1m_plus', en: '1+ month', hi: '1 महीने से ज़्यादा', hing: '1 mahine se zyada' },
      { id: 'flex', en: 'Flexible / No rush', hi: 'लचीला / कोई जल्दी नहीं', hing: 'Flexible / Koi jaldi nahi' },
    ],
  },
  quantity: {
    id: 'quantity',
    missing: {
      en: 'How many pieces do you need, and how long should each one be?',
      hi: 'आपको कितने पीस चाहिए, और हर एक कितना लंबा होना चाहिए?',
      hing: 'Kitne pieces chahiye, aur har ek kitna lamba hona chahiye?',
    },
    vague: {
      en: 'You mentioned "{quote}". How many exactly?',
      hi: 'आपने "{quote}" कहा। ठीक-ठीक कितने चाहिए?',
      hing: 'Aapne "{quote}" bola tha. Exact kitne chahiye?',
    },
    type: 'single',
    options: [
      { id: '1_5', en: '1 to 5', hi: '1 से 5', hing: '1 se 5' },
      { id: '6_15', en: '6 to 15', hi: '6 से 15', hing: '6 se 15' },
      { id: '16_30', en: '16 to 30', hi: '16 से 30', hing: '16 se 30' },
      { id: 'monthly', en: 'Ongoing, every month', hi: 'हर महीने लगातार', hing: 'Har mahine, ongoing' },
    ],
  },
  pages: {
    id: 'pages',
    missing: {
      en: 'Which pages do you need on your website?',
      hi: 'आपको अपनी वेबसाइट पर कौन-कौन से पेज चाहिए?',
      hing: 'Aapko apni website par kaun-kaun se pages chahiye?',
    },
    vague: {
      en: 'You mentioned "{quote}". Please select the exact pages needed:',
      hi: 'आपने "{quote}" कहा। कृपया ज़रूरी पेज चुनें:',
      hing: 'Aapne "{quote}" bola tha. Exact kaunse pages chahiye?',
    },
    type: 'multi',
    options: [
      { id: 'home', en: 'Home', hi: 'होम (Home)', hing: 'Home' },
      { id: 'about', en: 'About Us', hi: 'हमारे बारे में (About)', hing: 'About Us' },
      { id: 'services', en: 'Services / Products', hi: 'सेवाएं / प्रोडक्ट्स', hing: 'Services / Products' },
      { id: 'contact', en: 'Contact Us', hi: 'संपर्क (Contact)', hing: 'Contact Us' },
      { id: 'pricing', en: 'Pricing / Menu', hi: 'कीमतें / मेनू', hing: 'Pricing / Menu' },
      { id: 'blog', en: 'Blog / Gallery', hi: 'ब्लॉग / गैलरी', hing: 'Blog / Gallery' },
    ],
  },
  features: {
    id: 'features',
    missing: {
      en: 'Which key features do you want included?',
      hi: 'आप कौन-कौन से मुख्य फीचर्स शामिल करना चाहते हैं?',
      hing: 'Aapko kaun-kaun se main features chahiye?',
    },
    vague: {
      en: 'You mentioned "{quote}". Please pick the specific features you need:',
      hi: 'आपने "{quote}" कहा। कृपया खास फीचर्स चुनें:',
      hing: 'Aapne "{quote}" bola tha. Specific features select karein:',
    },
    type: 'multi',
    options: [
      { id: 'contact_form', en: 'Contact / Inquiry Form', hi: 'संपर्क फॉर्म', hing: 'Contact Form' },
      { id: 'whatsapp', en: 'WhatsApp Chat Button', hi: 'व्हाट्सएप चैट बटन', hing: 'WhatsApp Button' },
      { id: 'payment', en: 'Online Payment / Checkout', hi: 'ऑनलाइन पेमेंट', hing: 'Online Payment' },
      { id: 'login', en: 'User Login / Accounts', hi: 'यूज़र लॉगिन / अकाउंट', hing: 'User Login' },
      { id: 'booking', en: 'Appointment / Booking', hi: 'अपॉइंटमेंट / बुकिंग', hing: 'Booking / Appointment' },
      { id: 'admin', en: 'Admin Dashboard', hi: 'एडमिन डैशबोर्ड', hing: 'Admin Panel' },
    ],
  },
  content: {
    id: 'content',
    missing: {
      en: 'Who will provide the text, photos, and logo?',
      hi: 'टेक्स्ट, फोटो और लोगो कौन उपलब्ध कराएगा?',
      hing: 'Text, photos aur logo kaun provide karega?',
    },
    vague: {
      en: 'You mentioned "{quote}". Who will handle the content?',
      hi: 'आपने "{quote}" कहा। कंटेंट की जिम्मेदारी किसकी होगी?',
      hing: 'Aapne "{quote}" bola. Content kaun dega?',
    },
    type: 'single',
    options: [
      { id: 'client_all', en: 'I will send all text & photos', hi: 'मैं सारा टेक्स्ट और फोटो भेजूंगा', hing: 'Main sab text aur photos bhejunga' },
      { id: 'client_photos', en: 'I will send photos, you write text', hi: 'मैं फोटो भेजूंगा, आप टेक्स्ट लिखें', hing: 'Photos main dunga, text aap likhna' },
      { id: 'freelancer_all', en: 'Please arrange stock photos & text', hi: 'आप ही फोटो और टेक्स्ट तैयार करें', hing: 'Aap hi content aur stock photos lagao' },
    ],
  },
  budget: {
    id: 'budget',
    missing: {
      en: 'What is your comfortable budget range?',
      hi: 'आपका अनुमानित बजट कितना है?',
      hing: 'Aapka budget range kya hai?',
    },
    vague: {
      en: 'You mentioned "{quote}". Which budget range fits best?',
      hi: 'आपने "{quote}" कहा। कौन सा बजट सही रहेगा?',
      hing: 'Aapne "{quote}" bola tha. Kaunsa budget range fit rahega?',
    },
    type: 'single',
    options: [
      { id: 'low', en: 'Under ₹10,000', hi: '₹10,000 से कम', hing: '₹10,000 ke andar (Low)' },
      { id: 'mid', en: '₹10,000 – ₹25,000', hi: '₹10,000 – ₹25,000', hing: '₹10,000 – ₹25,000' },
      { id: 'high', en: '₹25,000 – ₹50,000', hi: '₹25,000 – ₹50,000', hing: '₹25,000 – ₹50,000' },
      { id: 'premium', en: '₹50,000+', hi: '₹50,000 से ज़्यादा', hing: '₹50,000+' },
    ],
  },
  definition_of_done: {
    id: 'definition_of_done',
    missing: {
      en: 'When will you consider this project complete (Definition of Done)?',
      hi: 'आप इस प्रोजेक्ट को कब पूरा मानेंगे?',
      hing: 'Aap project ko kab complete (final) maanenge?',
    },
    vague: {
      en: 'You mentioned "{quote}". What marks final completion?',
      hi: 'आपने "{quote}" कहा। काम पूरा होने की शर्त क्या होगी?',
      hing: 'Aapne "{quote}" bola. Final completion kab maana jaaye?',
    },
    type: 'single',
    options: [
      { id: 'client_approval', en: 'After my final review & approval', hi: 'मेरी अंतिम मंजूरी के बाद', hing: 'Mere final approval ke baad' },
      { id: 'go_live', en: 'When live on my domain/store', hi: 'डोमेन/स्टोर पर लाइव होने के बाद', hing: 'Domain par live hone ke baad' },
      { id: 'handover', en: 'After source files & handover', hi: 'फाइलें और हैंडओवर मिलने के बाद', hing: 'Files handover hone ke baad' },
    ],
  },
  design: {
    id: 'design',
    missing: {
      en: 'What design style do you prefer?',
      hi: 'आपको किस तरह का डिज़ाइन पसंद है?',
      hing: 'Aapko kaisa design style pasand hai?',
    },
    vague: {
      en: 'You mentioned "{quote}". Which exact style should we follow?',
      hi: 'आपने "{quote}" कहा। किस तरह का डिज़ाइन रखें?',
      hing: 'Aapne "{quote}" bola. Exact kaisa design style rakhein?',
    },
    type: 'single',
    options: [
      { id: 'minimal', en: 'Clean & Minimal', hi: 'साफ और मिनिमल', hing: 'Clean & Minimal' },
      { id: 'bold', en: 'Bold & Colorful', hi: 'बोल्ड और रंगीन', hing: 'Bold & Colorful' },
      { id: 'corporate', en: 'Corporate / Professional', hi: 'कॉर्पोरेट / प्रोफेशनल', hing: 'Corporate / Professional' },
      { id: 'have_ref', en: 'I have a reference link (will share below)', hi: 'मेरे पास रेफरेंस लिंक है (नीचे लिखूंगा)', hing: 'Mere paas reference link hai (neeche likhunga)' },
    ],
  },
  domain: {
    id: 'domain',
    missing: {
      en: 'Do you already have a domain name & hosting?',
      hi: 'क्या आपके पास पहले से डोमेन और होस्टिंग है?',
      hing: 'Kya aapke paas domain aur hosting pehle se hai?',
    },
    vague: {
      en: 'You mentioned "{quote}". What is the domain/hosting status?',
      hi: 'आपने "{quote}" कहा। डोमेन/होस्टिंग की क्या स्थिति है?',
      hing: 'Aapne "{quote}" bola. Domain/hosting ka kya status hai?',
    },
    type: 'single',
    options: [
      { id: 'have_both', en: 'Yes, I have both domain & hosting', hi: 'हाँ, दोनों मेरे पास हैं', hing: 'Haan, dono mere paas hain' },
      { id: 'need_help', en: 'No, please help me buy & set up', hi: 'नहीं, खरीदने और सेटअप में मदद चाहिए', hing: 'Nahi, lene aur setup mein help chahiye' },
      { id: 'free_host', en: 'Use free hosting (Vercel/Netlify)', hi: 'फ्री होस्टिंग इस्तेमाल करें', hing: 'Free hosting use karo (Vercel/Netlify)' },
    ],
  },
};

export const FOLLOWUP_QUESTIONS = {
  payMethods: {
    id: 'payMethods',
    parentSlot: 'features',
    prompt: {
      en: 'Which payment methods do your customers need?',
      hi: 'आपके ग्राहकों को कौन से पेमेंट तरीके चाहिए?',
      hing: 'Customers ke liye kaunse payment methods chahiye?',
    },
    type: 'multi',
    options: [
      { id: 'upi', en: 'UPI (GPay / PhonePe)', hi: 'UPI (GPay / PhonePe)', hing: 'UPI (GPay / PhonePe)' },
      { id: 'card', en: 'Debit / Credit Card', hi: 'डेबिट / क्रेडिट कार्ड', hing: 'Debit / Credit Card' },
      { id: 'cod', en: 'Cash on Delivery (COD)', hi: 'कैश ऑन डिलीवरी (COD)', hing: 'Cash on Delivery (COD)' },
      { id: 'netbanking', en: 'NetBanking', hi: 'नेट बैंकिंग', hing: 'NetBanking' },
    ],
  },
  loginMethod: {
    id: 'loginMethod',
    parentSlot: 'features',
    prompt: {
      en: 'How should users log in?',
      hi: 'यूज़र लॉगिन कैसे करेंगे?',
      hing: 'Users login kaise karenge?',
    },
    type: 'single',
    options: [
      { id: 'otp', en: 'Phone Number + OTP', hi: 'फ़ोन नंबर + OTP', hing: 'Phone + OTP' },
      { id: 'email', en: 'Email & Password', hi: 'ईमेल और पासवर्ड', hing: 'Email & Password' },
      { id: 'google', en: 'Continue with Google', hi: 'गूगल से लॉगिन', hing: 'Google Login' },
    ],
  },
  mustHave: {
    id: 'mustHave',
    parentSlot: 'budget',
    prompt: {
      en: 'For this budget, what is the #1 must-have priority?',
      hi: 'इस बजट में सबसे ज़रूरी प्राथमिकता क्या है?',
      hing: 'Is budget mein sabse zaroori #1 priority kya hai?',
    },
    type: 'single',
    options: [
      { id: 'launch_fast', en: 'Basic version fast launch', hi: 'बेसिक वर्जन जल्दी लॉन्च', hing: 'Basic version jaldi launch' },
      { id: 'design_first', en: 'Best visual design first', hi: 'बेहतरीन डिज़ाइन पहले', hing: 'Design best hona chahiye' },
      { id: 'core_func', en: 'One core feature working well', hi: 'एक मुख्य फीचर अच्छे से चले', hing: 'Ek main feature pakka chale' },
    ],
  },
};

export const FOLLOWUPS = [
  { when: { slot: 'features', has: 'payment' }, ask: 'payMethods' },
  { when: { slot: 'features', has: 'login' }, ask: 'loginMethod' },
  { when: { slot: 'budget', value: 'low' }, ask: 'mustHave' },
];

export const CLIENT_UI_TEXT = {
  en: {
    title: 'Project Clarification Form',
    subtitle: 'Quick 1-minute check so we build exactly what you want.',
    extraLabel: 'Anything else? Type or speak',
    extraPlaceholder: 'Any reference links, colors, or extra requests...',
    micNote: 'If mic does not work on your browser, use your phone keyboard mic.',
    speakBtn: 'Speak',
    listeningBtn: 'Listening...',
    submitBtn: 'Generate Reply & Share',
    waBtn: 'Share on WhatsApp',
    smsBtn: 'Share on SMS',
    copyBtn: 'Copy Reply Text',
    copied: 'Copied!',
    followUpBadge: 'Follow-up',
    readyTitle: 'Your reply is ready!',
    readySub: 'Send this directly to your freelancer:',
    emptyForm: 'No missing questions in this link. Ask your freelancer for a new link.',
    aiTailoredBadge: 'AI tailored',
    typeAnswerPlaceholder: 'Type your answer...',
    autoSending: 'Sending answers straight to your freelancer...',
    autoSentRelay: 'Sent straight to your freelancer! No copy-pasting needed.',
    autoSentLocal: 'Saved in this browser for your freelancer. On another device? Tap WhatsApp or SMS below too.',
    autoSendFail: 'Auto-delivery did not reach the server. Please tap WhatsApp, SMS, or Copy below.',
    manualBackupLabel: 'Or share manually as backup:',
  },
  hi: {
    title: 'प्रोजेक्ट स्पष्टीकरण फॉर्म',
    subtitle: 'सिर्फ 1 मिनट में सवाल चुनें ताकि सही काम हो सके।',
    extraLabel: 'कुछ और जोड़ना है? टाइप करें या बोलें',
    extraPlaceholder: 'कोई रेफरेंस लिंक, रंग या अतिरिक्त मांग लिखें...',
    micNote: 'माइक काम न करे तो अपने कीबोर्ड का माइक इस्तेमाल करें।',
    speakBtn: 'बोलें',
    listeningBtn: 'सुन रहा है...',
    submitBtn: 'जवाब तैयार करें',
    waBtn: 'WhatsApp पर भेजें',
    smsBtn: 'SMS पर भेजें',
    copyBtn: 'जवाब कॉपी करें',
    copied: 'कॉपी हो गया!',
    followUpBadge: 'फॉलो-अप',
    readyTitle: 'आपका जवाब तैयार है!',
    readySub: 'इसे सीधे अपने फ्रीलांसर को भेजें:',
    emptyForm: 'इस लिंक में कोई सवाल नहीं है। कृपया नया लिंक मांगें।',
    aiTailoredBadge: 'AI सवाल',
    typeAnswerPlaceholder: 'अपना जवाब यहाँ लिखें...',
    autoSending: 'जवाब सीधे आपके फ्रीलांसर तक भेजा जा रहा है...',
    autoSentRelay: 'सीधे फ्रीलांसर की स्क्रीन पर भेज दिया गया! कॉपी-पेस्ट की जरूरत नहीं।',
    autoSentLocal: 'इस ब्राउज़र में सेव हो गया है। फ्रीलांसर दूसरे डिवाइस पर हैं? तो नीचे WhatsApp या SMS भी भेज दें।',
    autoSendFail: 'ऑटो-डिलीवरी सर्वर तक नहीं पहुँच पाई। कृपया नीचे WhatsApp, SMS या कॉपी दबाएं।',
    manualBackupLabel: 'या बैकअप के लिए मैन्युअल रूप से भेजें:',
  },
  hing: {
    title: 'Project Clarification Form',
    subtitle: 'Bas 1 minute mein select karein taaki exact wahi bane jo aapko chahiye.',
    extraLabel: 'Kuch aur add karna hai? Type karein ya bolein',
    extraPlaceholder: 'Koi reference link, colors ya extra request likhein...',
    micNote: 'Mic kaam na kare to keyboard ka mic use karo.',
    speakBtn: 'Bolein',
    listeningBtn: 'Sun raha hai...',
    submitBtn: 'Reply Generate Karein',
    waBtn: 'WhatsApp par bhejein',
    smsBtn: 'SMS par bhejein',
    copyBtn: 'Reply Copy Karein',
    copied: 'Copy ho gaya!',
    followUpBadge: 'Follow-up',
    readyTitle: 'Aapka reply ready hai!',
    readySub: 'Ise seedha apne freelancer ko bhejein:',
    emptyForm: 'Is link mein koi questions nahi hain. Naya link maangein.',
    aiTailoredBadge: 'AI tailored',
    typeAnswerPlaceholder: 'Apna jawaab yahan likhein...',
    autoSending: 'Aapke answers seedha freelancer ko bheje ja rahe hain...',
    autoSentRelay: 'Seedha freelancer ki screen par bhej diya gaya! Copy-paste ki zaroorat nahi.',
    autoSentLocal: 'Is browser mein save ho gaya. Agar freelancer doosre device par hai to neeche WhatsApp ya SMS bhi bhej dein.',
    autoSendFail: 'Auto-delivery server tak nahi pahunch payi. Please neeche WhatsApp, SMS ya Copy tap karein.',
    manualBackupLabel: 'Ya backup ke liye manually share karein:',
  },
};

export function getOptionLabel(slotOrFollowupId, optionId, lang = 'en') {
  const bank = QUESTIONS[slotOrFollowupId] || FOLLOWUP_QUESTIONS[slotOrFollowupId];
  if (!bank) return optionId;
  const opt = bank.options.find((o) => o.id === optionId);
  return opt ? opt[lang] || opt.en : optionId;
}
