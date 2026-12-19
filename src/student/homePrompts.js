// What the student home says, in English, Hindi, Tamil, Malayalam, Telugu and Kannada.
// The welcome is built at run time: the base sentence plus only the languages this device can speak. Short, plain, read aloud.
// Rules: one thing at a time; never ask yes/no unless it matters (only "is this you?");
// never put the word "no" in a prompt (the microphone can hear the app and take it as the answer).
// Names are matched in English letters, because class lists are typed that way.

const fmt = (n) => (n == null ? '0' : Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));
const spaced = (d) => String(d).split('').join(' ');
const orList = (names, or) => {
  const n = Array.isArray(names) ? names : [];
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} ${or} ${n[n.length - 1]}`;
};

/** Languages offered on the student home, in menu order, with their own names. */
export const HOME_LANGS = [
  { code: 'en-IN', native: 'English' },
  { code: 'hi-IN', native: 'हिंदी' },
  { code: 'ta-IN', native: 'தமிழ்' },
  { code: 'ml-IN', native: 'മലയാളം' },
  { code: 'te-IN', native: 'తెలుగు' },
  { code: 'kn-IN', native: 'ಕನ್ನಡ' },
];

export const HOME_PROMPTS = {
  'en-IN': {
    welcome: 'Awaaz Pariksha. Say your test code. Or say practice, or my results.',
    offer: (names) => `To change the language, say ${orList(names, 'or')}.`,
    resume: (title) => `You have a test to finish: ${title}. Say continue. Or say a new test code.`,
    sayCode: 'Say your test code.',
    codeHelp: 'Say the six digits of your test code, like four, two, seven.',
    goOn: (digits) => `${spaced(digits)}. Go on.`,
    notFound: (code) => `I could not find test ${spaced(code)}. Please say the code again.`,
    found: (t) => `${t.title}. ${t.questions} questions${t.total_minutes ? `, ${t.total_minutes} minutes` : ''}. Now say your name.`,
    sayName: 'Say your name.',
    cantHear: 'I could not hear you. Please speak a little louder.',
    nameNotFound: (cls) => `I could not find that name${cls ? ` in ${cls}` : ''}. Say your name again, or your roll number.`,
    isThatYou: (m) => `${m.name}, roll ${m.roll}? Say yes, or say your name again.`,
    starting: (first) => `Thank you, ${first}. Starting your test.`,
    already: 'You have already submitted this test. Thank you.',
    askHelp: 'Please ask your teacher for help.',
    needApproval: 'You started this test on another device. Please ask your teacher to let you continue here. Wait here.',
    refused: 'Your teacher did not allow this. Please continue on your first device.',
    practiceIntro: (list) =>
      list.length
        ? `Practice. ${list.map((p, i) => `${i + 1}: ${p.title}`).join('. ')}. ${list.length + 1}: the built-in practice paper. Say a number to start. Your teacher can see practice on their papers.`
        : 'Practice paper, 8 questions. Say start, or 1.',
    practiceGo: (title) => `Starting practice: ${title}.`,
    scored: (r, got, max) => `${r.title}. You scored ${fmt(got)} out of ${fmt(max)}.`,
    qMark: (q) => `Question ${q.question_no}: ${fmt(q.marks)} out of ${fmt(q.max)}.${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `You submitted ${title}. Your teacher has not shared the marks yet.`,
    noResults: 'You have nothing to hear yet. Your marks come here after your teacher checks them.',
    sayNext: 'Say test, or practice.',
    switched: 'English.',
    needVoice: (name) => `${name} needs a ${name} voice on this device. I will carry on in English for now.`,
    langName: { 'en-IN': 'English', 'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'ml-IN': 'Malayalam', 'te-IN': 'Telugu', 'kn-IN': 'Kannada' },
  },
  'hi-IN': {
    welcome: 'आवाज़ परीक्षा। अपना टेस्ट कोड बोलिए। या अभ्यास बोलिए, या रिज़ल्ट।',
    offer: (names) => `भाषा बदलने के लिए ${orList(names, 'या')} बोलिए।`,
    resume: (title) => `आपका एक टेस्ट बाकी है: ${title}। जारी रखने के लिए "जारी रखो" बोलिए। या नया टेस्ट कोड बोलिए।`,
    sayCode: 'अपना टेस्ट कोड बोलिए।',
    codeHelp: 'टेस्ट कोड के छह अंक बोलिए, जैसे चार, दो, सात।',
    goOn: (digits) => `${spaced(digits)}। आगे बोलिए।`,
    notFound: (code) => `टेस्ट ${spaced(code)} नहीं मिला। कृपया कोड फिर से बोलिए।`,
    found: (t) => `${t.title}। ${t.questions} प्रश्न${t.total_minutes ? `, ${t.total_minutes} मिनट` : ''}। अब अपना नाम बोलिए।`,
    sayName: 'अपना नाम बोलिए।',
    cantHear: 'आवाज़ नहीं आई। कृपया थोड़ा ज़ोर से बोलिए।',
    nameNotFound: (cls) => `यह नाम${cls ? ` ${cls} में` : ''} नहीं मिला। अपना नाम फिर से बोलिए, या रोल नंबर।`,
    isThatYou: (m) => `${m.name}, रोल ${m.roll}? हाँ बोलिए, या अपना नाम फिर से बोलिए।`,
    starting: (first) => `धन्यवाद, ${first}। आपका टेस्ट शुरू हो रहा है।`,
    already: 'आप यह टेस्ट पहले ही जमा कर चुके हैं। धन्यवाद।',
    askHelp: 'कृपया अपने टीचर से मदद लीजिए।',
    needApproval: 'आपने यह टेस्ट दूसरे डिवाइस पर शुरू किया था। टीचर से कहिए कि आपको यहाँ जारी रखने दें। यहीं रुकिए।',
    refused: 'टीचर ने अनुमति नहीं दी। कृपया पहले डिवाइस पर जारी रखिए।',
    practiceIntro: (list) =>
      list.length
        ? `अभ्यास। ${list.map((p, i) => `${i + 1}: ${p.title}`).join('। ')}। ${list.length + 1}: पहले से बना अभ्यास पेपर। शुरू करने के लिए नंबर बोलिए। आपके शिक्षक उनके पेपर पर आपका अभ्यास देख सकते हैं।`
        : 'अभ्यास पेपर, 8 प्रश्न। शुरू या एक बोलिए।',
    practiceGo: (title) => `अभ्यास शुरू: ${title}।`,
    scored: (r, got, max) => `${r.title}। आपको ${fmt(max)} में से ${fmt(got)} अंक मिले।`,
    qMark: (q) => `प्रश्न ${q.question_no}: ${fmt(q.max)} में से ${fmt(q.marks)}।${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `आपने ${title} जमा कर दिया है। टीचर ने अभी अंक नहीं बताए हैं।`,
    noResults: 'अभी सुनने के लिए कुछ नहीं है। टीचर के जाँचने के बाद अंक यहाँ आएँगे।',
    sayNext: 'टेस्ट बोलिए, या अभ्यास।',
    switched: 'हिंदी।',
    needVoice: (name) => `${name} के लिए इस डिवाइस पर ${name} आवाज़ चाहिए। अभी हिंदी में ही जारी रखते हैं।`,
    langName: { 'en-IN': 'अंग्रेज़ी', 'hi-IN': 'हिंदी', 'ta-IN': 'तमिल', 'ml-IN': 'मलयालम', 'te-IN': 'तेलुगु', 'kn-IN': 'कन्नड़' },
  },
  'ta-IN': {
    welcome: 'ஆவாஸ் பரீக்ஷா. உங்கள் டெஸ்ட் கோடைச் சொல்லுங்கள். அல்லது பயிற்சி, அல்லது ரிசல்ட் என்று சொல்லுங்கள்.',
    offer: (names) => `மொழியை மாற்ற ${orList(names, 'அல்லது')} என்று சொல்லுங்கள்.`,
    resume: (title) => `முடிக்க வேண்டிய டெஸ்ட் ஒன்று உள்ளது: ${title}. தொடர, தொடரு என்று சொல்லுங்கள். அல்லது புதிய டெஸ்ட் கோடைச் சொல்லுங்கள்.`,
    sayCode: 'உங்கள் டெஸ்ட் கோடைச் சொல்லுங்கள்.',
    codeHelp: 'டெஸ்ட் கோடின் ஆறு எண்களைச் சொல்லுங்கள், உதாரணமாக நான்கு, இரண்டு, ஏழு.',
    goOn: (digits) => `${spaced(digits)}. தொடர்ந்து சொல்லுங்கள்.`,
    notFound: (code) => `டெஸ்ட் ${spaced(code)} கிடைக்கவில்லை. கோடைத் திரும்பச் சொல்லுங்கள்.`,
    found: (t) => `${t.title}. ${t.questions} கேள்விகள்${t.total_minutes ? `, ${t.total_minutes} நிமிடங்கள்` : ''}. இப்போது உங்கள் பெயரைச் சொல்லுங்கள்.`,
    sayName: 'உங்கள் பெயரைச் சொல்லுங்கள்.',
    cantHear: 'உங்கள் குரல் கேட்கவில்லை. கொஞ்சம் சத்தமாகப் பேசுங்கள்.',
    nameNotFound: (cls) => `இந்தப் பெயர்${cls ? ` ${cls} வகுப்பில்` : ''} கிடைக்கவில்லை. உங்கள் பெயரையோ ரோல் நம்பரையோ திரும்பச் சொல்லுங்கள்.`,
    isThatYou: (m) => `${m.name}, ரோல் ${m.roll}? ஆம் என்று சொல்லுங்கள், அல்லது உங்கள் பெயரைத் திரும்பச் சொல்லுங்கள்.`,
    starting: (first) => `நன்றி, ${first}. உங்கள் டெஸ்ட் தொடங்குகிறது.`,
    already: 'இந்த டெஸ்டை நீங்கள் ஏற்கனவே சமர்ப்பித்துவிட்டீர்கள். நன்றி.',
    askHelp: 'உங்கள் ஆசிரியரிடம் உதவி கேளுங்கள்.',
    needApproval: 'இந்த டெஸ்டை வேறு சாதனத்தில் தொடங்கினீர்கள். இங்கே தொடர உங்கள் ஆசிரியரிடம் அனுமதி கேளுங்கள். இங்கேயே காத்திருங்கள்.',
    refused: 'உங்கள் ஆசிரியர் அனுமதி தரவில்லை. முதல் சாதனத்திலேயே தொடருங்கள்.',
    practiceIntro: (list) =>
      list.length
        ? `பயிற்சி. ${list.map((p, i) => `${i + 1}: ${p.title}`).join('. ')}. தொடங்க ஒரு எண்ணைச் சொல்லுங்கள்.`
        : 'பயிற்சித் தாள், 8 கேள்விகள். தொடங்கு என்று சொல்லுங்கள்.',
    practiceGo: (title) => `பயிற்சி தொடங்குகிறது: ${title}.`,
    scored: (r, got, max) => `${r.title}. ${fmt(max)} மதிப்பெண்களுக்கு ${fmt(got)} மதிப்பெண்கள் பெற்றீர்கள்.`,
    qMark: (q) => `கேள்வி ${q.question_no}: ${fmt(q.max)} இல் ${fmt(q.marks)}.${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `${title} சமர்ப்பித்துவிட்டீர்கள். உங்கள் ஆசிரியர் இன்னும் மதிப்பெண்களைப் பகிரவில்லை.`,
    noResults: 'உங்கள் மதிப்பெண்கள் இன்னும் வரவில்லை. ஆசிரியர் சரிபார்த்த பிறகு அவை இங்கே வரும்.',
    sayNext: 'டெஸ்ட், அல்லது பயிற்சி என்று சொல்லுங்கள்.',
    switched: 'தமிழ்.',
    needVoice: (name) => `${name} பேச இந்தச் சாதனத்தில் ${name} குரல் தேவை. இப்போதைக்கு தமிழிலேயே தொடர்கிறேன்.`,
    langName: { 'en-IN': 'ஆங்கிலம்', 'hi-IN': 'இந்தி', 'ta-IN': 'தமிழ்', 'ml-IN': 'மலையாளம்', 'te-IN': 'தெலுங்கு', 'kn-IN': 'கன்னடம்' },
  },
  'ml-IN': {
    welcome: 'ആവാസ് പരീക്ഷ. നിങ്ങളുടെ ടെസ്റ്റ് കോഡ് പറയൂ. അല്ലെങ്കിൽ പ്രാക്ടീസ്, അല്ലെങ്കിൽ റിസൾട്ട് എന്ന് പറയൂ.',
    offer: (names) => `ഭാഷ മാറ്റാൻ ${orList(names, 'അല്ലെങ്കിൽ')} എന്ന് പറയൂ.`,
    resume: (title) => `പൂർത്തിയാക്കാനുള്ള ഒരു ടെസ്റ്റ് ഉണ്ട്: ${title}. തുടരാൻ, തുടരുക എന്ന് പറയൂ. അല്ലെങ്കിൽ പുതിയ ടെസ്റ്റ് കോഡ് പറയൂ.`,
    sayCode: 'നിങ്ങളുടെ ടെസ്റ്റ് കോഡ് പറയൂ.',
    codeHelp: 'ടെസ്റ്റ് കോഡിലെ ആറ് അക്കങ്ങൾ പറയൂ, ഉദാഹരണത്തിന് നാല്, രണ്ട്, ഏഴ്.',
    goOn: (digits) => `${spaced(digits)}. തുടർന്ന് പറയൂ.`,
    notFound: (code) => `ടെസ്റ്റ് ${spaced(code)} കണ്ടെത്താനായില്ല. കോഡ് വീണ്ടും പറയൂ.`,
    found: (t) => `${t.title}. ${t.questions} ചോദ്യങ്ങൾ${t.total_minutes ? `, ${t.total_minutes} മിനിറ്റ്` : ''}. ഇനി നിങ്ങളുടെ പേര് പറയൂ.`,
    sayName: 'നിങ്ങളുടെ പേര് പറയൂ.',
    cantHear: 'ശബ്ദം കേട്ടില്ല. കുറച്ചുകൂടി ഉറക്കെ പറയൂ.',
    nameNotFound: (cls) => `ഈ പേര്${cls ? ` ${cls} ക്ലാസിൽ` : ''} കണ്ടെത്താനായില്ല. നിങ്ങളുടെ പേരോ റോൾ നമ്പറോ വീണ്ടും പറയൂ.`,
    isThatYou: (m) => `${m.name}, റോൾ ${m.roll}? അതെ എന്ന് പറയൂ, അല്ലെങ്കിൽ നിങ്ങളുടെ പേര് വീണ്ടും പറയൂ.`,
    starting: (first) => `നന്ദി, ${first}. നിങ്ങളുടെ ടെസ്റ്റ് തുടങ്ങുന്നു.`,
    already: 'ഈ ടെസ്റ്റ് നിങ്ങൾ ഇതിനകം സമർപ്പിച്ചു. നന്ദി.',
    askHelp: 'ദയവായി നിങ്ങളുടെ ടീച്ചറോട് സഹായം ചോദിക്കൂ.',
    needApproval: 'ഈ ടെസ്റ്റ് മറ്റൊരു ഉപകരണത്തിൽ തുടങ്ങിയതാണ്. ഇവിടെ തുടരാൻ ടീച്ചറോട് അനുവാദം ചോദിക്കൂ. ഇവിടെ കാത്തിരിക്കൂ.',
    refused: 'ടീച്ചർ അനുവാദം നൽകിയില്ല. ആദ്യത്തെ ഉപകരണത്തിൽ തുടരൂ.',
    practiceIntro: (list) =>
      list.length
        ? `പ്രാക്ടീസ്. ${list.map((p, i) => `${i + 1}: ${p.title}`).join('. ')}. തുടങ്ങാൻ ഒരു നമ്പർ പറയൂ.`
        : 'പ്രാക്ടീസ് പേപ്പർ, 8 ചോദ്യങ്ങൾ. തുടങ്ങാം എന്ന് പറയൂ.',
    practiceGo: (title) => `പ്രാക്ടീസ് തുടങ്ങുന്നു: ${title}.`,
    scored: (r, got, max) => `${r.title}. ${fmt(max)} ൽ ${fmt(got)} മാർക്ക് കിട്ടി.`,
    qMark: (q) => `ചോദ്യം ${q.question_no}: ${fmt(q.max)} ൽ ${fmt(q.marks)}.${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `${title} നിങ്ങൾ സമർപ്പിച്ചു. ടീച്ചർ ഇതുവരെ മാർക്ക് പങ്കുവെച്ചിട്ടില്ല.`,
    noResults: 'നിങ്ങളുടെ മാർക്ക് ഇതുവരെ വന്നിട്ടില്ല. ടീച്ചർ പരിശോധിച്ച ശേഷം ഇവിടെ വരും.',
    sayNext: 'ടെസ്റ്റ്, അല്ലെങ്കിൽ പ്രാക്ടീസ് എന്ന് പറയൂ.',
    switched: 'മലയാളം.',
    needVoice: (name) => `${name} സംസാരിക്കാൻ ഈ ഉപകരണത്തിൽ ${name} ശബ്ദം വേണം. ഇപ്പോൾ മലയാളത്തിൽ തന്നെ തുടരുന്നു.`,
    langName: { 'en-IN': 'ഇംഗ്ലീഷ്', 'hi-IN': 'ഹിന്ദി', 'ta-IN': 'തമിഴ്', 'ml-IN': 'മലയാളം', 'te-IN': 'തെലുങ്ക്', 'kn-IN': 'കന്നഡ' },
  },
  'te-IN': {
    welcome: 'ఆవాజ్ పరీక్ష. మీ టెస్ట్ కోడ్ చెప్పండి. లేదా ప్రాక్టీస్, లేదా రిజల్ట్ అని చెప్పండి.',
    offer: (names) => `భాష మార్చడానికి ${orList(names, 'లేదా')} అని చెప్పండి.`,
    resume: (title) => `మీరు పూర్తి చేయాల్సిన టెస్ట్ ఒకటి ఉంది: ${title}. కొనసాగించడానికి, కొనసాగించు అని చెప్పండి. లేదా కొత్త టెస్ట్ కోడ్ చెప్పండి.`,
    sayCode: 'మీ టెస్ట్ కోడ్ చెప్పండి.',
    codeHelp: 'టెస్ట్ కోడ్‌లోని ఆరు అంకెలు చెప్పండి, ఉదాహరణకు నాలుగు, రెండు, ఏడు.',
    goOn: (digits) => `${spaced(digits)}. కొనసాగించండి.`,
    notFound: (code) => `టెస్ట్ ${spaced(code)} దొరకలేదు. కోడ్ మళ్ళీ చెప్పండి.`,
    found: (t) => `${t.title}. ${t.questions} ప్రశ్నలు${t.total_minutes ? `, ${t.total_minutes} నిమిషాలు` : ''}. ఇప్పుడు మీ పేరు చెప్పండి.`,
    sayName: 'మీ పేరు చెప్పండి.',
    cantHear: 'మీ గొంతు వినపడలేదు. కొంచెం గట్టిగా మాట్లాడండి.',
    nameNotFound: (cls) => `ఈ పేరు${cls ? ` ${cls} తరగతిలో` : ''} దొరకలేదు. మీ పేరు లేదా రోల్ నంబర్ మళ్ళీ చెప్పండి.`,
    isThatYou: (m) => `${m.name}, రోల్ ${m.roll}? అవును అని చెప్పండి, లేదా మీ పేరు మళ్ళీ చెప్పండి.`,
    starting: (first) => `ధన్యవాదాలు, ${first}. మీ టెస్ట్ మొదలవుతోంది.`,
    already: 'మీరు ఈ టెస్ట్‌ను ఇప్పటికే సమర్పించారు. ధన్యవాదాలు.',
    askHelp: 'దయచేసి మీ టీచర్‌ను సహాయం అడగండి.',
    needApproval: 'మీరు ఈ టెస్ట్‌ను వేరే పరికరంలో మొదలుపెట్టారు. ఇక్కడ కొనసాగించడానికి మీ టీచర్ అనుమతి అడగండి. ఇక్కడే వేచి ఉండండి.',
    refused: 'మీ టీచర్ అనుమతి ఇవ్వలేదు. మొదటి పరికరంలోనే కొనసాగించండి.',
    practiceIntro: (list) =>
      list.length
        ? `ప్రాక్టీస్. ${list.map((p, i) => `${i + 1}: ${p.title}`).join('. ')}. మొదలుపెట్టడానికి ఒక నంబర్ చెప్పండి.`
        : 'ప్రాక్టీస్ పేపర్, 8 ప్రశ్నలు. మొదలుపెట్టు అని చెప్పండి.',
    practiceGo: (title) => `ప్రాక్టీస్ మొదలవుతోంది: ${title}.`,
    scored: (r, got, max) => `${r.title}. ${fmt(max)} కి ${fmt(got)} మార్కులు వచ్చాయి.`,
    qMark: (q) => `ప్రశ్న ${q.question_no}: ${fmt(q.max)} కి ${fmt(q.marks)}.${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `మీరు ${title} సమర్పించారు. మీ టీచర్ ఇంకా మార్కులు పంచుకోలేదు.`,
    noResults: 'మీ మార్కులు ఇంకా రాలేదు. టీచర్ చూసిన తర్వాత ఇక్కడ వస్తాయి.',
    sayNext: 'టెస్ట్, లేదా ప్రాక్టీస్ అని చెప్పండి.',
    switched: 'తెలుగు.',
    needVoice: (name) => `${name} మాట్లాడటానికి ఈ పరికరంలో ${name} గొంతు కావాలి. ప్రస్తుతానికి తెలుగులోనే కొనసాగుతాను.`,
    langName: { 'en-IN': 'ఇంగ్లీష్', 'hi-IN': 'హిందీ', 'ta-IN': 'తమిళం', 'ml-IN': 'మలయాళం', 'te-IN': 'తెలుగు', 'kn-IN': 'కన్నడ' },
  },
  'kn-IN': {
    welcome: 'ಆವಾಜ್ ಪರೀಕ್ಷಾ. ನಿಮ್ಮ ಟೆಸ್ಟ್ ಕೋಡ್ ಹೇಳಿ. ಅಥವಾ ಪ್ರಾಕ್ಟೀಸ್, ಅಥವಾ ರಿಸಲ್ಟ್ ಎಂದು ಹೇಳಿ.',
    offer: (names) => `ಭಾಷೆ ಬದಲಾಯಿಸಲು ${orList(names, 'ಅಥವಾ')} ಎಂದು ಹೇಳಿ.`,
    resume: (title) => `ನೀವು ಮುಗಿಸಬೇಕಾದ ಒಂದು ಟೆಸ್ಟ್ ಇದೆ: ${title}. ಮುಂದುವರಿಸಲು, ಮುಂದುವರಿಸು ಎಂದು ಹೇಳಿ. ಅಥವಾ ಹೊಸ ಟೆಸ್ಟ್ ಕೋಡ್ ಹೇಳಿ.`,
    sayCode: 'ನಿಮ್ಮ ಟೆಸ್ಟ್ ಕೋಡ್ ಹೇಳಿ.',
    codeHelp: 'ಟೆಸ್ಟ್ ಕೋಡ್‌ನ ಆರು ಅಂಕೆಗಳನ್ನು ಹೇಳಿ, ಉದಾಹರಣೆಗೆ ನಾಲ್ಕು, ಎರಡು, ಏಳು.',
    goOn: (digits) => `${spaced(digits)}. ಮುಂದುವರಿಸಿ.`,
    notFound: (code) => `ಟೆಸ್ಟ್ ${spaced(code)} ಸಿಗಲಿಲ್ಲ. ಕೋಡ್ ಮತ್ತೆ ಹೇಳಿ.`,
    found: (t) => `${t.title}. ${t.questions} ಪ್ರಶ್ನೆಗಳು${t.total_minutes ? `, ${t.total_minutes} ನಿಮಿಷ` : ''}. ಈಗ ನಿಮ್ಮ ಹೆಸರು ಹೇಳಿ.`,
    sayName: 'ನಿಮ್ಮ ಹೆಸರು ಹೇಳಿ.',
    cantHear: 'ನಿಮ್ಮ ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಜೋರಾಗಿ ಮಾತನಾಡಿ.',
    nameNotFound: (cls) => `ಈ ಹೆಸರು${cls ? ` ${cls} ತರಗತಿಯಲ್ಲಿ` : ''} ಸಿಗಲಿಲ್ಲ. ನಿಮ್ಮ ಹೆಸರು ಅಥವಾ ರೋಲ್ ನಂಬರ್ ಮತ್ತೆ ಹೇಳಿ.`,
    isThatYou: (m) => `${m.name}, ರೋಲ್ ${m.roll}? ಹೌದು ಎಂದು ಹೇಳಿ, ಅಥವಾ ನಿಮ್ಮ ಹೆಸರನ್ನು ಮತ್ತೆ ಹೇಳಿ.`,
    starting: (first) => `ಧನ್ಯವಾದ, ${first}. ನಿಮ್ಮ ಟೆಸ್ಟ್ ಶುರುವಾಗುತ್ತಿದೆ.`,
    already: 'ನೀವು ಈ ಟೆಸ್ಟ್ ಅನ್ನು ಈಗಾಗಲೇ ಸಲ್ಲಿಸಿದ್ದೀರಿ. ಧನ್ಯವಾದ.',
    askHelp: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಟೀಚರ್ ಬಳಿ ಸಹಾಯ ಕೇಳಿ.',
    needApproval: 'ನೀವು ಈ ಟೆಸ್ಟ್ ಅನ್ನು ಬೇರೆ ಸಾಧನದಲ್ಲಿ ಶುರು ಮಾಡಿದ್ದೀರಿ. ಇಲ್ಲಿ ಮುಂದುವರಿಸಲು ನಿಮ್ಮ ಟೀಚರ್ ಅನುಮತಿ ಕೇಳಿ. ಇಲ್ಲೇ ಕಾಯಿರಿ.',
    refused: 'ನಿಮ್ಮ ಟೀಚರ್ ಅನುಮತಿ ಕೊಡಲಿಲ್ಲ. ಮೊದಲ ಸಾಧನದಲ್ಲೇ ಮುಂದುವರಿಸಿ.',
    practiceIntro: (list) =>
      list.length
        ? `ಪ್ರಾಕ್ಟೀಸ್. ${list.map((p, i) => `${i + 1}: ${p.title}`).join('. ')}. ಶುರು ಮಾಡಲು ಒಂದು ನಂಬರ್ ಹೇಳಿ.`
        : 'ಪ್ರಾಕ್ಟೀಸ್ ಪೇಪರ್, 8 ಪ್ರಶ್ನೆಗಳು. ಶುರು ಎಂದು ಹೇಳಿ.',
    practiceGo: (title) => `ಪ್ರಾಕ್ಟೀಸ್ ಶುರುವಾಗುತ್ತಿದೆ: ${title}.`,
    scored: (r, got, max) => `${r.title}. ${fmt(max)} ರಲ್ಲಿ ${fmt(got)} ಅಂಕಗಳು ಬಂದಿವೆ.`,
    qMark: (q) => `ಪ್ರಶ್ನೆ ${q.question_no}: ${fmt(q.max)} ರಲ್ಲಿ ${fmt(q.marks)}.${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `ನೀವು ${title} ಸಲ್ಲಿಸಿದ್ದೀರಿ. ನಿಮ್ಮ ಟೀಚರ್ ಇನ್ನೂ ಅಂಕಗಳನ್ನು ಹಂಚಿಕೊಂಡಿಲ್ಲ.`,
    noResults: 'ನಿಮ್ಮ ಅಂಕಗಳು ಇನ್ನೂ ಬಂದಿಲ್ಲ. ಟೀಚರ್ ಪರಿಶೀಲಿಸಿದ ನಂತರ ಇಲ್ಲಿ ಬರುತ್ತವೆ.',
    sayNext: 'ಟೆಸ್ಟ್, ಅಥವಾ ಪ್ರಾಕ್ಟೀಸ್ ಎಂದು ಹೇಳಿ.',
    switched: 'ಕನ್ನಡ.',
    needVoice: (name) => `${name} ಮಾತನಾಡಲು ಈ ಸಾಧನದಲ್ಲಿ ${name} ಧ್ವನಿ ಬೇಕು. ಸದ್ಯಕ್ಕೆ ಕನ್ನಡದಲ್ಲೇ ಮುಂದುವರಿಯುತ್ತೇನೆ.`,
    langName: { 'en-IN': 'ಇಂಗ್ಲಿಷ್', 'hi-IN': 'ಹಿಂದಿ', 'ta-IN': 'ತಮಿಳು', 'ml-IN': 'ಮಲಯಾಳಂ', 'te-IN': 'ತೆಲುಗು', 'kn-IN': 'ಕನ್ನಡ' },
  },
};

export const START_WORDS = /\b(start|begin|yes|haan|shuru|chalu|go)\b|शुरू|चालू|हाँ|हां|தொடங்கு|ஆரம்பி|ஆம்|சரி|തുടങ്ങ|ആരംഭ|അതെ|ശരി|మొదలు|ప్రారంభ|అవును|సరే|ಶುರು|ಪ್ರಾರಂಭ|ಹೌದು|ಸರಿ/i;
export const CONTINUE_WORDS = /\b(continue|resume|carry on|jaari)\b|जारी|आगे|தொடரு|தொடர்|തുടരുക|തുടര|కొనసాగించు|కొనసాగు|ಮುಂದುವರಿಸು|ಮುಂದುವರಿ/i;
export const RESET_WORDS = /\b(wrong|clear|start again|again|galat)\b|गलत|फिर से|दोबारा|தவறு|மறுபடி|തെറ്റ്|తప్పు|ತಪ್ಪು/i;

// Ordinal words in the six languages: "first", "पहला", "முதல்" … → 1.
const ORDINALS = [
  [1, /\b(first|1st|pehla|pehli|pahla)\b|पहला|पहली|पहले|முதல்|ആദ്യ|ఒకటవ|మొదటి|ಮೊದಲ/i],
  [2, /\b(second|2nd|doosra|dusra|doosri)\b|दूसरा|दूसरी|இரண்டாவது|രണ്ടാമ|రెండవ|ಎರಡನೇ/i],
  [3, /\b(third|3rd|teesra|tisra)\b|तीसरा|तीसरी|மூன்றாவது|മൂന്നാമ|మూడవ|ಮೂರನೇ/i],
  [4, /\b(fourth|4th|chautha)\b|चौथा|चौथी|நான்காவது|നാലാമ|నాల్గవ|ನಾಲ್ಕನೇ/i],
  [5, /\b(fifth|5th|paanchva)\b|पांचवा|पाँचवाँ|ஐந்தாவது|അഞ്ചാമ|ఐదవ|ಐದನೇ/i],
];
const WORDS_OF = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !/^(the|paper|practice|test|and|for|with|from)$/.test(w));

/**
 * Which of these options the student chose, as a 0-based index, or -1.
 * Works with a number ("1", "one", "number 2", "एक"), an ordinal ("the first one", "दूसरा"),
 * "last", a word from the title ("science", "fractions"), or "start"/"yes" when there is only one.
 * digitsOf turns spoken numbers into digits (session.spokenDigits).
 */
export function pickOption(text, titles, digitsOf) {
  const t = String(text || '').trim();
  const n = titles.length;
  if (!t || !n) return -1;
  // A word from a title wins over "one" used as a pronoun ("the sound one"), unless a number is said plainly.
  const said = new Set(WORDS_OF(t));
  const hits = titles.map((title, i) => ({ i, score: WORDS_OF(title).filter((w) => said.has(w)).length })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const byTitle = hits.length && (hits.length === 1 || hits[0].score > hits[1].score) ? hits[0].i : -1;
  const plainNumber = /\d|\b(number|no\.?)\b|नंबर|संख्या/i.test(t) || WORDS_OF(t).length === 0 || t.split(/\s+/).length <= 2;
  if (byTitle >= 0 && !plainNumber) return byTitle;
  const d = digitsOf ? digitsOf(t) : (t.match(/\d/g) || []).join('');
  if (d && d.length <= 2 && Number(d) >= 1 && Number(d) <= n) return Number(d) - 1;
  if (d.length > 1 && Number(d[0]) >= 1 && Number(d[0]) <= n) return Number(d[0]) - 1;
  for (const [k, re] of ORDINALS) if (re.test(t)) return k <= n ? k - 1 : -1;
  if (/\b(last|aakhri|akhri)\b|आखिरी|अंतिम/i.test(t)) return n - 1;
  if (byTitle >= 0) return byTitle;
  if (n === 1 && START_WORDS.test(t)) return 0;
  return -1;
}
