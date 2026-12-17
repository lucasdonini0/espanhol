// Beginner grammar topics: a short rule card each (in English, examples in Spanish)
// plus a description the AI uses to write exercises about it.
// Examples are [spanish, english]. Chilean-specific notes are marked with the flag.

export const TOPICS = [
  {
    id: 'ser-estar', icon: 'smile', title: 'Ser vs estar', short: 'Two verbs for "to be"',
    rule: {
      intro: 'Spanish has two verbs for "to be". <b>Ser</b> is for what something <i>is</i> (identity, origin, job, time, permanent traits). <b>Estar</b> is for <i>how</i> or <i>where</i> something is right now (feelings, states, location).',
      tables: [
        { head: ['', 'ser', 'estar'], rows: [
          ['yo', 'soy', 'estoy'], ['tú', 'eres', 'estás'], ['él / ella / usted', 'es', 'está'],
          ['nosotros', 'somos', 'estamos'], ['ellos / ustedes', 'son', 'están']] },
      ],
      points: [
        '<b>Ser</b>: Soy brasileño. Es profesora. Son las tres. La fiesta es en mi casa (events use ser).',
        '<b>Estar</b>: Estoy cansado. ¿Dónde está el metro? La sopa está fría.',
        'Some adjectives change meaning: <i>es aburrido</i> (he is boring) vs <i>está aburrido</i> (he is bored).',
      ],
      chile: 'In Chile you will hear <b>¿Cómo estái?</b> instead of ¿cómo estás?, and <b>erís / soi</b> instead of eres (casual voseo).',
      examples: [['Soy de Brasil, pero estoy en Santiago.', "I'm from Brazil, but I'm in Santiago."], ['¿Estái bien?', 'Are you OK? (Chilean casual)']],
    },
    ai: 'ser vs estar in the present tense (identity/origin/profession/time with ser; feelings/states/location with estar).',
  },
  {
    id: 'present', icon: 'pen', title: 'Present tense', short: '-ar, -er, -ir verbs',
    rule: {
      intro: 'Take off the ending (<b>-ar / -er / -ir</b>) and add the ending for the person. The verb ending already says who, so <i>yo, tú</i>… are often dropped.',
      tables: [
        { head: ['', 'hablar', 'comer', 'vivir'], rows: [
          ['yo', 'hablo', 'como', 'vivo'], ['tú', 'hablas', 'comes', 'vives'], ['él / ella / usted', 'habla', 'come', 'vive'],
          ['nosotros', 'hablamos', 'comemos', 'vivimos'], ['ellos / ustedes', 'hablan', 'comen', 'viven']] },
      ],
      points: [
        'Latin America uses <b>ustedes</b> for "you all" (no vosotros).',
        'Common irregular "yo" forms: tengo (tener), hago (hacer), salgo (salir), voy (ir), sé (saber).',
        'Stem changes: querer → quiero, poder → puedo, pedir → pido (not in nosotros: queremos).',
      ],
      chile: 'Chilean casual "tú" forms: <b>hablái, comís, vivís, querís, tenís</b> (¿Qué querís? ¿Tenís hora?). Understand them; in writing, standard forms are always fine.',
      examples: [['Trabajo en una oficina y vivo en Ñuñoa.', 'I work in an office and I live in Ñuñoa.'], ['¿Hablái inglés?', 'Do you speak English? (Chilean casual)']],
    },
    ai: 'present tense of regular -ar/-er/-ir verbs and very common irregular ones (tener, hacer, ir, querer, poder).',
  },
  {
    id: 'gender', icon: 'book', title: 'Gender & articles', short: 'el, la, un, una',
    rule: {
      intro: 'Every noun is masculine or feminine, and the words around it agree with it.',
      tables: [
        { head: ['', 'masculine', 'feminine'], rows: [
          ['the (one)', 'el', 'la'], ['the (many)', 'los', 'las'], ['a / some', 'un / unos', 'una / unas']] },
      ],
      points: [
        'Usually <b>-o</b> is masculine (el libro) and <b>-a</b> is feminine (la casa).',
        'Exceptions to learn: el día, el mapa, el problema, el idioma, la mano, la foto, la moto.',
        '<b>-ción, -dad</b> are feminine (la canción, la ciudad). <b>-or</b> is usually masculine (el color).',
        'a + el = <b>al</b>, de + el = <b>del</b>: Voy al centro. Vengo del trabajo.',
      ],
      chile: 'Chilean words to learn with their article: <b>la micro</b> (the bus), <b>el depa</b> (apartment), <b>la guagua</b> (baby), <b>la luca</b> (1000 pesos), <b>el carrete</b> (party).',
      examples: [['La micro pasa por el centro.', 'The bus goes through downtown.'], ['Tengo un problema con la moto.', 'I have a problem with the motorbike.']],
    },
    ai: 'noun gender and articles (el/la/los/las/un/una, al/del), including common exceptions (el día, el problema, la mano).',
  },
  {
    id: 'adjectives', icon: 'sparkles', title: 'Adjectives', short: 'Agreement and position',
    rule: {
      intro: 'Adjectives match the noun in <b>gender</b> and <b>number</b>, and usually go <b>after</b> the noun.',
      points: [
        'un auto <b>rojo</b>, una casa <b>roja</b>, unos autos <b>rojos</b>, unas casas <b>rojas</b>.',
        'Adjectives ending in <b>-e</b> or a consonant only change for plural: grande → grandes, fácil → fáciles.',
        'Nationalities: chileno / chilena, español / española, inglés / inglesa.',
        'A few go before: <b>buen</b> día, <b>mucho</b> trabajo, <b>otra</b> vez, <b>gran</b> amigo.',
      ],
      chile: 'Chilean adjectives you will hear all the time: <b>bacán</b> (cool), <b>fome</b> (boring), <b>harto</b> (a lot), <b>cuático</b> (crazy/intense), <b>pulento</b> (great).',
      examples: [['La película estuvo fome.', 'The movie was boring.'], ['Tengo hartos amigos chilenos.', 'I have lots of Chilean friends.']],
    },
    ai: 'adjective agreement in gender and number and adjective position after the noun.',
  },
  {
    id: 'gustar', icon: 'star', title: 'Gustar', short: 'Me gusta, me gustan',
    rule: {
      intro: '<b>Gustar</b> works backwards: the thing you like is the subject. <i>Me gusta el café</i> = "coffee pleases me".',
      tables: [
        { head: ['who likes it', 'one thing / verb', 'many things'], rows: [
          ['me (I)', 'me gusta', 'me gustan'], ['te (you)', 'te gusta', 'te gustan'], ['le (he/she/you formal)', 'le gusta', 'le gustan'],
          ['nos (we)', 'nos gusta', 'nos gustan'], ['les (they/you all)', 'les gusta', 'les gustan']] },
      ],
      points: [
        'One thing or a verb → <b>gusta</b>: Me gusta bailar. Me gusta la música.',
        'Several things → <b>gustan</b>: Me gustan los completos.',
        'To say who: <b>A María le gusta</b>… <b>A mí me gusta</b>… (for emphasis).',
        'Same pattern: encantar (me encanta = I love it), importar, doler (me duele la cabeza).',
      ],
      chile: 'Chileans also say <b>me tinca</b> = I like the idea / I have a feeling: ¿Te tinca ir al cine? (Do you feel like going to the cinema?)',
      examples: [['Me encantan las sopaipillas.', 'I love sopaipillas.'], ['¿Te tinca un completo?', 'Do you fancy a completo?']],
    },
    ai: 'gustar-type verbs (me gusta / me gustan, te/le/nos/les, encantar, doler).',
  },
  {
    id: 'tener-hay', icon: 'basket', title: 'Tener & hay', short: 'Have, have to, there is',
    rule: {
      intro: '<b>Tener</b> = to have. <b>Tener que + verb</b> = to have to. <b>Hay</b> = there is / there are (never changes).',
      tables: [
        { head: ['', 'tener'], rows: [['yo', 'tengo'], ['tú', 'tienes'], ['él / ella / usted', 'tiene'], ['nosotros', 'tenemos'], ['ellos / ustedes', 'tienen']] },
      ],
      points: [
        'Tener for age and feelings: <b>Tengo 25 años. Tengo hambre / sed / frío / sueño.</b>',
        '<b>Tengo que</b> trabajar mañana = I have to work tomorrow.',
        '<b>Hay</b> un problema. <b>Hay</b> muchas micros. ¿<b>Hay</b> pan?',
        'Hay vs estar: <i>Hay</i> un banco cerca (there is a bank). <i>El banco está</i> cerca (the bank is near).',
      ],
      chile: 'Casual Chilean: <b>¿Tenís…?</b> = do you have…? (¿Tenís cambio?). <b>Hay que</b> + verb = you/we have to (Hay que pagar con la bip).',
      examples: [['Tengo que tomar la micro a las ocho.', 'I have to take the bus at eight.'], ['¿Hay una farmacia por aquí?', 'Is there a pharmacy around here?']],
    },
    ai: 'tener (incl. tener + años/hambre/frío), tener que + infinitive, hay vs está.',
  },
  {
    id: 'ir-a', icon: 'next', title: 'Future with ir a', short: 'Voy a comer',
    rule: {
      intro: 'The easiest way to talk about the future: <b>ir</b> (conjugated) + <b>a</b> + verb in infinitive.',
      tables: [
        { head: ['', 'ir a + verb'], rows: [['yo', 'voy a comer'], ['tú', 'vas a comer'], ['él / ella / usted', 'va a comer'], ['nosotros', 'vamos a comer'], ['ellos / ustedes', 'van a comer']] },
      ],
      points: [
        'Mañana <b>voy a estudiar</b>. ¿Qué <b>vas a hacer</b> el finde?',
        '<b>Vamos a</b> + verb also means "let\'s": ¡Vamos a bailar!',
        'Do not forget the <b>a</b>: voy <b>a</b> ir (not "voy ir").',
      ],
      chile: 'Chileans say <b>el finde</b> (weekend) and <b>al tiro</b> (right away): Voy al tiro.',
      examples: [['Vamos a ir al carrete el sábado.', "We're going to the party on Saturday."], ['¿Qué vai a hacer mañana?', 'What are you going to do tomorrow? (Chilean casual)']],
    },
    ai: 'near future with ir a + infinitive.',
  },
  {
    id: 'questions', icon: 'search', title: 'Asking questions', short: 'Qué, cómo, dónde…',
    rule: {
      intro: 'Question words always have an <b>accent</b>, and written questions open with <b>¿</b>.',
      tables: [
        { head: ['Spanish', 'English'], rows: [
          ['¿Qué?', 'what?'], ['¿Cómo?', 'how?'], ['¿Dónde? / ¿Adónde?', 'where? / where to?'], ['¿Cuándo?', 'when?'],
          ['¿Cuánto/a? ¿Cuántos/as?', 'how much? how many?'], ['¿Quién? ¿Quiénes?', 'who?'], ['¿Por qué?', 'why?'], ['¿Cuál? ¿Cuáles?', 'which? what?']] },
      ],
      points: [
        '<b>¿Por qué?</b> (why, two words, accent) vs <b>porque</b> (because).',
        '<b>¿Cuál es tu nombre?</b> — use cuál (not qué) before ser for "what is…".',
        'Yes/no questions just change the tone: ¿Tienes hambre?',
      ],
      chile: 'In Chile: <b>¿Cuánto sale?</b> = how much is it? and <b>¿Cachai?</b> = you know? / got it?',
      examples: [['¿Cuánto sale el pasaje?', 'How much is the ticket?'], ['¿Dónde queda la estación?', 'Where is the station?']],
    },
    ai: 'question words (qué, cómo, dónde, cuándo, cuánto, quién, por qué, cuál) and por qué vs porque.',
  },
  {
    id: 'past', icon: 'clock', title: 'Simple past', short: 'Hablé, comí, viví',
    rule: {
      intro: 'The <b>pretérito</b> is for finished actions: ayer, la semana pasada, el sábado…',
      tables: [
        { head: ['', 'hablar', 'comer / vivir'], rows: [
          ['yo', 'hablé', 'comí / viví'], ['tú', 'hablaste', 'comiste / viviste'], ['él / ella / usted', 'habló', 'comió / vivió'],
          ['nosotros', 'hablamos', 'comimos / vivimos'], ['ellos / ustedes', 'hablaron', 'comieron / vivieron']] },
      ],
      points: [
        'The accent matters: <b>hablo</b> (I speak) vs <b>habló</b> (he spoke).',
        'Very common irregulars: fui (ir and ser), tuve (tener), hice (hacer), estuve (estar), pude (poder).',
        'Spelling: llegar → lle<b>gu</b>é, buscar → bus<b>qu</b>é, empezar → empe<b>c</b>é.',
      ],
      chile: 'Chileans use this past a lot where Spain would say "he comido": <b>¿Comiste?</b> = have you eaten?',
      examples: [['Ayer fui a la feria y compré palta.', 'Yesterday I went to the market and bought avocado.'], ['¿Cómo lo pasaste en el carrete?', 'How was the party for you?']],
    },
    ai: 'pretérito indefinido (simple past) of regular verbs and common irregulars (ir/ser fui, tener tuve, hacer hice, estar estuve).',
  },
  {
    id: 'reflexive', icon: 'replay', title: 'Reflexive verbs', short: 'Me llamo, me levanto',
    rule: {
      intro: 'Some verbs carry a pronoun that points back to the subject: <b>llamarse, levantarse, ducharse, acostarse, sentirse</b>.',
      tables: [
        { head: ['', 'levantarse'], rows: [['yo', 'me levanto'], ['tú', 'te levantas'], ['él / ella / usted', 'se levanta'], ['nosotros', 'nos levantamos'], ['ellos / ustedes', 'se levantan']] },
      ],
      points: [
        'The pronoun goes before the verb: <b>Me</b> ducho a las siete.',
        'With an infinitive it can stick to the end: Voy a <b>ducharme</b> = <b>Me</b> voy a duchar.',
        'Some change meaning: ir (go) → <b>irse</b> (leave): Me voy = I\'m leaving.',
      ],
      chile: 'Very Chilean: <b>Me voy al tiro</b> (I\'m leaving right now) and <b>¿Te quedái?</b> (are you staying?).',
      examples: [['Me llamo Lucas y me levanto temprano.', 'My name is Lucas and I get up early.'], ['Ya, me voy. ¡Chao!', 'OK, I\'m off. Bye!']],
    },
    ai: 'reflexive verbs (llamarse, levantarse, ducharse, irse, sentirse) and the position of me/te/se/nos.',
  },
  {
    id: 'por-para', icon: 'link', title: 'Por vs para', short: 'Two words for "for"',
    rule: {
      intro: 'Both can mean "for", but they are used differently. A simple way to start:',
      points: [
        '<b>Para</b> = goal, destination, recipient, deadline: Es <b>para</b> ti. Voy <b>para</b> la casa. Estudio <b>para</b> aprender. <b>Para</b> el lunes.',
        '<b>Por</b> = cause, through/around, exchange, duration, by means of: Gracias <b>por</b> todo. Camino <b>por</b> el parque. Lo compré <b>por</b> cinco lucas. Hablamos <b>por</b> WhatsApp.',
        'Fixed phrases: por favor, por eso, por fin, por supuesto, por ejemplo.',
      ],
      chile: 'Chileans shorten <b>para</b> to <b>pa\'</b> when speaking: ¿Vai pa\' la casa? (Are you going home?)',
      examples: [['Este regalo es para mi polola.', 'This gift is for my girlfriend.'], ['Gracias por la ayuda.', 'Thanks for the help.']],
    },
    ai: 'por vs para at a basic level (para = goal/recipient/destination/deadline, por = cause/through/exchange/means, fixed phrases).',
  },
  {
    id: 'chileno', icon: 'chat', title: 'Chilean Spanish', short: 'Voseo, po, cachai',
    rule: {
      intro: 'Chileans speak fast, drop sounds and use their own "tú" forms. You don\'t need to speak like this, but you do need to <i>understand</i> it.',
      tables: [
        { head: ['standard', 'Chilean casual'], rows: [
          ['¿Cómo estás?', '¿Cómo estái?'], ['¿Qué quieres?', '¿Qué querís?'], ['¿Tienes…?', '¿Tenís…?'],
          ['¿Entiendes?', '¿Cachai?'], ['eres', 'erís / soi'], ['para', 'pa\''], ['pues (yes / so)', 'po (sí po, ya po)']] },
      ],
      points: [
        '-as → <b>-ái</b> (hablas → hablái), -es / -ís → <b>-ís</b> (comes → comís, vives → vivís).',
        '<b>Ya</b> = OK / yes. <b>Al tiro</b> = right now. <b>Harto</b> = a lot. <b>Luca</b> = 1000 pesos.',
        'The final <b>s</b> is often dropped in speech: "lo\' amigo\'" = los amigos.',
      ],
      chile: 'Careful: <b>weón</b> can be friendly between friends or an insult, depending on tone. Avoid it until you know the people well.',
      examples: [['Ya po, nos vemos al tiro.', 'OK then, see you in a moment.'], ['¿Cachai lo que te digo?', 'Get what I\'m saying?']],
    },
    ai: 'understanding Chilean colloquial Spanish: voseo chileno (estái, querís, tenís, erís), po, cachai, ya, al tiro, harto, luca, pa\'. Exercises ask the learner to understand or convert between Chilean casual and standard Spanish.',
  },
];

export const WORDS_TOPIC = {
  id: 'my-words', icon: 'star', title: 'My saved words', short: 'Words you saved',
  ai: 'vocabulary practice with the learner\'s saved words (use these words, in simple sentences).',
};
