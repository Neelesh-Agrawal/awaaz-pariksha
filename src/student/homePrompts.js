// What the student home says, in English, Hindi and Tamil. Short, plain, read aloud.
// Rules: one thing at a time; never ask yes/no unless it matters (only "is this you?");
// never put the word "no" in a prompt (the microphone can hear the app and take it as the answer).
// Names are matched in English letters, because class lists are typed that way.

const fmt = (n) => (n == null ? '0' : Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));
const spaced = (d) => String(d).split('').join(' ');

export const HOME_PROMPTS = {
  'en-IN': {
    welcome: 'Awaaz Pariksha. Say your test code. Or say practice, or my results. For Hindi, say Hindi. For Tamil, say Tamil.',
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
        ? `Practice. ${list.map((p, i) => `${i + 1}: ${p.title}`).join('. ')}. Say a number to start.`
        : 'Practice paper, 8 questions. Say start.',
    practiceGo: (title) => `Starting practice: ${title}.`,
    scored: (r, got, max) => `${r.title}. You scored ${fmt(got)} out of ${fmt(max)}.`,
    qMark: (q) => `Question ${q.question_no}: ${fmt(q.marks)} out of ${fmt(q.max)}.${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `You submitted ${title}. Your teacher has not shared the marks yet.`,
    noResults: 'You have nothing to hear yet. Your marks come here after your teacher checks them.',
    sayNext: 'Say test, or practice.',
    switched: 'English.',
    needVoice: (name) => `${name} needs a ${name} voice on this device. I will carry on in English for now.`,
    langName: { 'en-IN': 'English', 'hi-IN': 'Hindi', 'ta-IN': 'Tamil' },
  },
  'hi-IN': {
    welcome: 'आवाज़ परीक्षा। अपना टेस्ट कोड बोलिए। या अभ्यास बोलिए, या रिज़ल्ट। अंग्रेज़ी के लिए English बोलिए। तमिल के लिए Tamil बोलिए।',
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
        ? `अभ्यास। ${list.map((p, i) => `${i + 1}: ${p.title}`).join('। ')}। शुरू करने के लिए नंबर बोलिए।`
        : 'अभ्यास पेपर, 8 प्रश्न। शुरू बोलिए।',
    practiceGo: (title) => `अभ्यास शुरू: ${title}।`,
    scored: (r, got, max) => `${r.title}। आपको ${fmt(max)} में से ${fmt(got)} अंक मिले।`,
    qMark: (q) => `प्रश्न ${q.question_no}: ${fmt(q.max)} में से ${fmt(q.marks)}।${q.feedback ? ` ${q.feedback}` : ''}`,
    waiting: (title) => `आपने ${title} जमा कर दिया है। टीचर ने अभी अंक नहीं बताए हैं।`,
    noResults: 'अभी सुनने के लिए कुछ नहीं है। टीचर के जाँचने के बाद अंक यहाँ आएँगे।',
    sayNext: 'टेस्ट बोलिए, या अभ्यास।',
    switched: 'हिंदी।',
    needVoice: (name) => `${name} के लिए इस डिवाइस पर ${name} आवाज़ चाहिए। अभी हिंदी में ही जारी रखते हैं।`,
    langName: { 'en-IN': 'अंग्रेज़ी', 'hi-IN': 'हिंदी', 'ta-IN': 'तमिल' },
  },
  'ta-IN': {
    welcome: 'ஆவாஸ் பரீக்ஷா. உங்கள் டெஸ்ட் கோடைச் சொல்லுங்கள். அல்லது பயிற்சி, அல்லது ரிசல்ட் என்று சொல்லுங்கள். ஆங்கிலத்திற்கு English என்று சொல்லுங்கள். இந்திக்கு Hindi என்று சொல்லுங்கள்.',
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
    langName: { 'en-IN': 'ஆங்கிலம்', 'hi-IN': 'இந்தி', 'ta-IN': 'தமிழ்' },
  },
};

export const START_WORDS = /\b(start|begin|yes|haan|shuru|chalu|go)\b|शुरू|चालू|हाँ|हां|தொடங்கு|ஆரம்பி|ஆம்|சரி/i;
export const CONTINUE_WORDS = /\b(continue|resume|carry on|jaari)\b|जारी|आगे|தொடரு|தொடர்/i;
export const RESET_WORDS = /\b(wrong|clear|start again|again|galat)\b|गलत|फिर से|दोबारा|தவறு|மறுபடி/i;
