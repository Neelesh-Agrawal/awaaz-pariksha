// Demo data for the finale and for trying the platform: one class of made-up students, a short
// syllabus, and one ready-made test (code 427913) to fall back on if live AI drafting fails.
// The names are invented. Do not replace them with real students' names.

export const DEMO_SCHOOL = 'Demo School for the Blind';
export const DEMO_CODE = '427913';

export const DEMO_STUDENTS = [
  { roll: '11', name: 'Aarav Mehta' },
  { roll: '12', name: 'Kavya Iyer' },
  { roll: '13', name: 'Imran Shaikh' },
  { roll: '14', name: 'Riya Sharma' },
  { roll: '15', name: 'Tenzin Dorje' },
  { roll: '16', name: 'Meera Pillai' },
];

export const DEMO_SYLLABUS = `Photosynthesis: green plants make their own food. Leaves take in carbon dioxide from the air through tiny pores called stomata. Roots take in water. Chlorophyll, the green pigment in leaves, traps the energy of sunlight. Using this energy, the plant turns carbon dioxide and water into glucose (a sugar) and gives out oxygen. Glucose is stored as starch or used for energy. Plants are called producers because almost all other living things depend on the food they make. Without sunlight, photosynthesis stops.`;

export const DEMO_REQUEST = {
  board: 'CBSE',
  className: 'Class 8',
  subject: 'Science',
  chapters: 'Photosynthesis',
  syllabus: DEMO_SYLLABUS,
  written: 3,
  mcq: 2,
  totalMarks: 20,
  language: 'en-IN',
};

// A hand-checked backup paper, in the same shape the AI returns.
export const DEMO_QUESTIONS = [
  {
    type: 'text',
    text: 'What is photosynthesis? Explain it in your own words.',
    marks: 5,
    chapter: 'Photosynthesis',
    concept: 'Meaning of photosynthesis',
    options: [],
    answer_index: -1,
    rubric: [
      { point: 'Says green plants make their own food', marks: 2 },
      { point: 'Mentions sunlight as the source of energy', marks: 1 },
      { point: 'Mentions carbon dioxide and water as what the plant uses', marks: 2 },
    ],
    model_answer: 'Photosynthesis is how green plants make their own food. Using the energy of sunlight, they turn carbon dioxide from the air and water from the soil into glucose, and give out oxygen.',
  },
  {
    type: 'text',
    text: 'Why do leaves need chlorophyll?',
    marks: 4,
    chapter: 'Photosynthesis',
    concept: 'Role of chlorophyll',
    options: [],
    answer_index: -1,
    rubric: [
      { point: 'Chlorophyll traps or absorbs the energy of sunlight', marks: 2 },
      { point: 'This energy is used to make food (glucose)', marks: 2 },
    ],
    model_answer: 'Chlorophyll traps the energy of sunlight, and the leaf uses that energy to turn carbon dioxide and water into food.',
  },
  {
    type: 'text',
    text: 'A plant is kept in a dark cupboard for a week. What will happen to its food making, and why?',
    marks: 5,
    chapter: 'Photosynthesis',
    concept: 'Sunlight is needed',
    options: [],
    answer_index: -1,
    rubric: [
      { point: 'Food making (photosynthesis) stops or slows down', marks: 2 },
      { point: 'Because there is no sunlight to give energy', marks: 2 },
      { point: 'The plant uses up its stored food or becomes weak', marks: 1 },
    ],
    model_answer: 'Photosynthesis stops because there is no sunlight to provide energy, so the plant cannot make food and uses up its stored starch.',
  },
  {
    type: 'mcq',
    text: 'Which gas do leaves take in from the air for photosynthesis?',
    marks: 3,
    chapter: 'Photosynthesis',
    concept: 'Raw materials',
    options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'],
    answer_index: 1,
    rubric: [{ point: 'Chooses carbon dioxide', marks: 3 }],
    model_answer: 'Carbon dioxide',
  },
  {
    type: 'mcq',
    text: 'Why are plants called producers?',
    marks: 3,
    chapter: 'Photosynthesis',
    concept: 'Plants as producers',
    options: ['They grow very tall', 'They make their own food', 'They live for many years', 'They need a lot of water'],
    answer_index: 1,
    rubric: [{ point: 'Chooses "they make their own food"', marks: 3 }],
    model_answer: 'They make their own food',
  },
];

// Versions of the backup paper in every Indian language the student home offers, so the demo works in every language the student
// home offers. (Teachers' own papers are translated by /api/translate when they publish.)
export const DEMO_TRANSLATIONS = {
  'hi-IN': [
    { text: 'प्रकाश संश्लेषण (photosynthesis) क्या है? अपने शब्दों में समझाइए।', options: [] },
    { text: 'पत्तियों को क्लोरोफिल (chlorophyll) की ज़रूरत क्यों होती है?', options: [] },
    { text: 'एक पौधे को एक हफ़्ते तक अँधेरी अलमारी में रखा गया। उसके भोजन बनाने का क्या होगा, और क्यों?', options: [] },
    { text: 'प्रकाश संश्लेषण के लिए पत्तियाँ हवा से कौन-सी गैस लेती हैं?', options: ['ऑक्सीजन', 'कार्बन डाइऑक्साइड', 'नाइट्रोजन', 'हाइड्रोजन'] },
    { text: 'पौधों को उत्पादक (producers) क्यों कहा जाता है?', options: ['वे बहुत ऊँचे होते हैं', 'वे अपना भोजन खुद बनाते हैं', 'वे कई साल तक जीते हैं', 'उन्हें बहुत पानी चाहिए'] },
  ],
  'ta-IN': [
    { text: 'ஒளிச்சேர்க்கை (photosynthesis) என்றால் என்ன? உங்கள் சொந்த வார்த்தைகளில் விளக்குங்கள்.', options: [] },
    { text: 'இலைகளுக்கு பச்சையம் (chlorophyll) ஏன் தேவை?', options: [] },
    { text: 'ஒரு செடி ஒரு வாரம் இருட்டான அலமாரியில் வைக்கப்படுகிறது. அதன் உணவு தயாரிப்புக்கு என்ன நடக்கும், ஏன்?', options: [] },
    { text: 'ஒளிச்சேர்க்கைக்காக இலைகள் காற்றிலிருந்து எந்த வாயுவை எடுத்துக்கொள்கின்றன?', options: ['ஆக்ஸிஜன்', 'கார்பன் டை ஆக்சைடு', 'நைட்ரஜன்', 'ஹைட்ரஜன்'] },
    { text: 'தாவரங்கள் ஏன் உற்பத்தியாளர்கள் (producers) என்று அழைக்கப்படுகின்றன?', options: ['அவை மிக உயரமாக வளர்கின்றன', 'அவை தங்கள் உணவைத் தாங்களே தயாரிக்கின்றன', 'அவை பல ஆண்டுகள் வாழ்கின்றன', 'அவற்றுக்கு நிறைய தண்ணீர் தேவை'] },
  ],
  'ml-IN': [
    { text: 'പ്രകാശസംശ്ലേഷണം (photosynthesis) എന്നാൽ എന്ത്? നിങ്ങളുടെ സ്വന്തം വാക്കുകളിൽ വിശദീകരിക്കുക.', options: [] },
    { text: 'ഇലകൾക്ക് ഹരിതകം (chlorophyll) എന്തിനാണ് വേണ്ടത്?', options: [] },
    { text: 'ഒരു ചെടി ഒരാഴ്ച ഇരുട്ടുള്ള അലമാരയിൽ വെക്കുന്നു. അതിന്റെ ഭക്ഷണ നിർമ്മാണത്തിന് എന്ത് സംഭവിക്കും, എന്തുകൊണ്ട്?', options: [] },
    { text: 'പ്രകാശസംശ്ലേഷണത്തിനായി ഇലകൾ വായുവിൽ നിന്ന് ഏത് വാതകമാണ് എടുക്കുന്നത്?', options: ['ഓക്സിജൻ', 'കാർബൺ ഡൈ ഓക്സൈഡ്', 'നൈട്രജൻ', 'ഹൈഡ്രജൻ'] },
    { text: 'സസ്യങ്ങളെ ഉത്പാദകർ (producers) എന്ന് വിളിക്കുന്നത് എന്തുകൊണ്ട്?', options: ['അവ വളരെ ഉയരത്തിൽ വളരുന്നു', 'അവ സ്വന്തം ഭക്ഷണം ഉണ്ടാക്കുന്നു', 'അവ വർഷങ്ങളോളം ജീവിക്കുന്നു', 'അവയ്ക്ക് ധാരാളം വെള്ളം വേണം'] },
  ],
  'te-IN': [
    { text: 'కిరణజన్య సంయోగక్రియ (photosynthesis) అంటే ఏమిటి? మీ సొంత మాటల్లో వివరించండి.', options: [] },
    { text: 'ఆకులకు పత్రహరితం (chlorophyll) ఎందుకు అవసరం?', options: [] },
    { text: 'ఒక మొక్కను ఒక వారం పాటు చీకటి అల్మారాలో ఉంచారు. దాని ఆహార తయారీకి ఏమవుతుంది, ఎందుకు?', options: [] },
    { text: 'కిరణజన్య సంయోగక్రియ కోసం ఆకులు గాలి నుండి ఏ వాయువును తీసుకుంటాయి?', options: ['ఆక్సిజన్', 'కార్బన్ డయాక్సైడ్', 'నైట్రోజన్', 'హైడ్రోజన్'] },
    { text: 'మొక్కలను ఉత్పత్తిదారులు (producers) అని ఎందుకు అంటారు?', options: ['అవి చాలా ఎత్తుగా పెరుగుతాయి', 'అవి తమ ఆహారాన్ని తామే తయారు చేసుకుంటాయి', 'అవి చాలా సంవత్సరాలు జీవిస్తాయి', 'వాటికి చాలా నీరు కావాలి'] },
  ],
  'kn-IN': [
    { text: 'ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ (photosynthesis) ಎಂದರೇನು? ನಿಮ್ಮ ಸ್ವಂತ ಮಾತುಗಳಲ್ಲಿ ವಿವರಿಸಿ.', options: [] },
    { text: 'ಎಲೆಗಳಿಗೆ ಪತ್ರಹರಿತ್ತು (chlorophyll) ಏಕೆ ಬೇಕು?', options: [] },
    { text: 'ಒಂದು ಗಿಡವನ್ನು ಒಂದು ವಾರ ಕತ್ತಲೆಯ ಕಪಾಟಿನಲ್ಲಿ ಇಡಲಾಗಿದೆ. ಅದರ ಆಹಾರ ತಯಾರಿಕೆಗೆ ಏನಾಗುತ್ತದೆ, ಏಕೆ?', options: [] },
    { text: 'ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆಗಾಗಿ ಎಲೆಗಳು ಗಾಳಿಯಿಂದ ಯಾವ ಅನಿಲವನ್ನು ತೆಗೆದುಕೊಳ್ಳುತ್ತವೆ?', options: ['ಆಮ್ಲಜನಕ', 'ಇಂಗಾಲದ ಡೈಆಕ್ಸೈಡ್', 'ಸಾರಜನಕ', 'ಜಲಜನಕ'] },
    { text: 'ಸಸ್ಯಗಳನ್ನು ಉತ್ಪಾದಕರು (producers) ಎಂದು ಏಕೆ ಕರೆಯುತ್ತಾರೆ?', options: ['ಅವು ತುಂಬಾ ಎತ್ತರವಾಗಿ ಬೆಳೆಯುತ್ತವೆ', 'ಅವು ತಮ್ಮ ಆಹಾರವನ್ನು ತಾವೇ ತಯಾರಿಸುತ್ತವೆ', 'ಅವು ಹಲವು ವರ್ಷ ಬದುಕುತ್ತವೆ', 'ಅವಕ್ಕೆ ತುಂಬಾ ನೀರು ಬೇಕು'] },
  ],
};

/** Adds the demo class and the ready-made test, if they are not there yet. Returns what it made. */
export async function seedDemo(store) {
  const classes = await store.listClasses();
  let cls = classes.find((c) => c.name === 'Class 8' && c.section === 'B');
  if (!cls) cls = await store.createClass({ name: 'Class 8', section: 'B' });
  const students = await store.listStudents(cls.id);
  if (!students.length) await store.replaceStudents(cls.id, DEMO_STUDENTS);

  const tests = await store.listTests();
  let test = tests.find((t) => t.title === 'Photosynthesis (ready-made backup)');
  if (!test) {
    test = await store.saveTest({
      title: 'Photosynthesis (ready-made backup)',
      class_id: cls.id,
      subject: 'Science',
      board: 'CBSE',
      chapters: 'Photosynthesis',
      syllabus: DEMO_SYLLABUS,
      language: 'en-IN',
      duration_min: 30,
      extra_time: true,
      total_marks: 20,
      source: 'typed',
      questions: DEMO_QUESTIONS,
      translations: DEMO_TRANSLATIONS,
      warnings: [],
    });
  } else if (Object.keys(DEMO_TRANSLATIONS).some((l) => !test.translations?.[l])) {
    // Made before the translations existed: add them (only text, never questions or marks).
    try {
      test = await store.saveTest({ id: test.id, translations: DEMO_TRANSLATIONS });
    } catch {
      /* a published test may refuse edits: it still works in English */
    }
  }
  const code = test.code || (await store.publishTest(test.id, DEMO_CODE));
  return { classId: cls.id, testId: test.id, code };
}
