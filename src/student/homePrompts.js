// What the student home says, in English and Hindi. Short, plain, read aloud.
// Rules: one thing at a time; never ask yes/no unless it matters (only "is this you?");
// never put the word "no" in a prompt (the microphone can hear the app and take it as the answer).
// Names are matched in English letters, because class lists are typed that way.

const fmt = (n) => (n == null ? '0' : Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));
const spaced = (d) => String(d).split('').join(' ');

export const HOME_PROMPTS = {
  'en-IN': {
    welcome: 'Awaaz Pariksha. Say your test code. Or say practice, or my results. For Hindi, say Hindi.',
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
  },
  'hi-IN': {
    welcome: 'आवाज़ परीक्षा। अपना टेस्ट कोड बोलिए। या अभ्यास बोलिए, या रिज़ल्ट। अंग्रेज़ी के लिए English बोलिए।',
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
  },
};

export const START_WORDS = /\b(start|begin|yes|haan|shuru|chalu|go)\b|शुरू|चालू|हाँ|हां/i;
export const CONTINUE_WORDS = /\b(continue|resume|carry on|jaari)\b|जारी|आगे/i;
export const RESET_WORDS = /\b(wrong|clear|start again|again|galat)\b|गलत|फिर से|दोबारा/i;
