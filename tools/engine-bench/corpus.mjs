/**
 * Invented timed segments in five languages, built from phrase banks with a
 * seeded generator, so every run of the benchmark translates the same text.
 */

/** @param {number} seed */
export function random(seed) {
    let state = seed >>> 0;

    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;

        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const BANKS = {
    es: {
        open: ["En esta sesión", "Como vimos la semana pasada", "Antes de seguir", "Para entenderlo mejor", "Ahora bien", "Por otro lado", "En la práctica", "Si lo pensamos un momento", "Dicho esto", "Al final del módulo"],
        subject: ["el equipo de diseño", "cada estudiante", "la empresa del ejemplo", "el modelo que proponemos", "nuestro grupo de trabajo", "la coordinadora del proyecto", "un buen análisis de datos", "la planificación anual", "el informe final", "la profesora invitada"],
        verb: ["revisa con calma", "necesita comparar", "explica paso a paso", "debe organizar", "suele subestimar", "intenta mejorar", "presenta de forma clara", "tiene que justificar", "analiza en detalle", "pone a prueba"],
        object: ["los resultados de la encuesta", "el presupuesto del segundo trimestre", "las fuentes que hemos citado", "los objetivos de aprendizaje", "el calendario de entregas", "las hipótesis del estudio", "los riesgos del plan", "la estructura del documento", "las conclusiones del capítulo", "los indicadores de calidad"],
        tail: ["antes de tomar una decisión", "con ejemplos muy concretos", "para evitar errores comunes", "sin perder de vista el contexto", "durante las próximas semanas", "en el foro de la asignatura", "con la ayuda de una tabla", "según los criterios acordados", "y lo comentaremos en clase", "aunque parezca sencillo"],
    },
    en: {
        open: ["In this session", "As we saw last week", "Before we move on", "To understand it better", "Now then", "On the other hand", "In practice", "If we think about it for a moment", "That said", "By the end of the module"],
        subject: ["the design team", "every student", "the company in the example", "the model we propose", "our working group", "the project coordinator", "a good data analysis", "the yearly plan", "the final report", "the guest lecturer"],
        verb: ["carefully reviews", "needs to compare", "explains step by step", "has to organise", "tends to underestimate", "tries to improve", "clearly presents", "must justify", "analyses in detail", "puts to the test"],
        object: ["the results of the survey", "the budget for the second quarter", "the sources we have cited", "the learning objectives", "the delivery schedule", "the hypotheses of the study", "the risks of the plan", "the structure of the document", "the conclusions of the chapter", "the quality indicators"],
        tail: ["before making a decision", "with very concrete examples", "to avoid common mistakes", "without losing sight of the context", "over the next few weeks", "in the course forum", "with the help of a table", "according to the agreed criteria", "and we will discuss it in class", "even if it looks simple"],
    },
    fr: {
        open: ["Dans cette séance", "Comme nous l'avons vu la semaine dernière", "Avant de continuer", "Pour mieux le comprendre", "Cela dit", "D'un autre côté", "En pratique", "Si l'on y réfléchit un instant", "Ensuite", "À la fin du module"],
        subject: ["l'équipe de conception", "chaque étudiant", "l'entreprise de l'exemple", "le modèle que nous proposons", "notre groupe de travail", "la coordinatrice du projet", "une bonne analyse des données", "la planification annuelle", "le rapport final", "la professeure invitée"],
        verb: ["examine calmement", "doit comparer", "explique pas à pas", "doit organiser", "a tendance à sous-estimer", "essaie d'améliorer", "présente clairement", "doit justifier", "analyse en détail", "met à l'épreuve"],
        object: ["les résultats de l'enquête", "le budget du deuxième trimestre", "les sources que nous avons citées", "les objectifs d'apprentissage", "le calendrier des remises", "les hypothèses de l'étude", "les risques du plan", "la structure du document", "les conclusions du chapitre", "les indicateurs de qualité"],
        tail: ["avant de prendre une décision", "avec des exemples très concrets", "pour éviter les erreurs courantes", "sans perdre de vue le contexte", "au cours des prochaines semaines", "dans le forum du cours", "à l'aide d'un tableau", "selon les critères convenus", "et nous en parlerons en classe", "même si cela paraît simple"],
    },
    it: {
        open: ["In questa lezione", "Come abbiamo visto la settimana scorsa", "Prima di andare avanti", "Per capirlo meglio", "Detto questo", "D'altra parte", "In pratica", "Se ci pensiamo un momento", "Adesso", "Alla fine del modulo"],
        subject: ["il gruppo di progettazione", "ogni studente", "l'azienda dell'esempio", "il modello che proponiamo", "il nostro gruppo di lavoro", "la coordinatrice del progetto", "una buona analisi dei dati", "la pianificazione annuale", "la relazione finale", "la docente ospite"],
        verb: ["rivede con calma", "deve confrontare", "spiega passo dopo passo", "deve organizzare", "tende a sottovalutare", "cerca di migliorare", "presenta in modo chiaro", "deve giustificare", "analizza nel dettaglio", "mette alla prova"],
        object: ["i risultati del sondaggio", "il bilancio del secondo trimestre", "le fonti che abbiamo citato", "gli obiettivi di apprendimento", "il calendario delle consegne", "le ipotesi dello studio", "i rischi del piano", "la struttura del documento", "le conclusioni del capitolo", "gli indicatori di qualità"],
        tail: ["prima di prendere una decisione", "con esempi molto concreti", "per evitare errori comuni", "senza perdere di vista il contesto", "nelle prossime settimane", "nel forum del corso", "con l'aiuto di una tabella", "secondo i criteri concordati", "e ne parleremo in classe", "anche se sembra semplice"],
    },
    pt: {
        open: ["Nesta sessão", "Como vimos na semana passada", "Antes de continuar", "Para entender melhor", "Agora", "Por outro lado", "Na prática", "Se pensarmos um momento", "Dito isto", "No final do módulo"],
        subject: ["a equipa de design", "cada estudante", "a empresa do exemplo", "o modelo que propomos", "o nosso grupo de trabalho", "a coordenadora do projeto", "uma boa análise de dados", "o planeamento anual", "o relatório final", "a professora convidada"],
        verb: ["revê com calma", "precisa de comparar", "explica passo a passo", "deve organizar", "costuma subestimar", "tenta melhorar", "apresenta de forma clara", "tem de justificar", "analisa em detalhe", "põe à prova"],
        object: ["os resultados do inquérito", "o orçamento do segundo trimestre", "as fontes que citámos", "os objetivos de aprendizagem", "o calendário de entregas", "as hipóteses do estudo", "os riscos do plano", "a estrutura do documento", "as conclusões do capítulo", "os indicadores de qualidade"],
        tail: ["antes de tomar uma decisão", "com exemplos muito concretos", "para evitar erros comuns", "sem perder de vista o contexto", "durante as próximas semanas", "no fórum da disciplina", "com a ajuda de uma tabela", "segundo os critérios acordados", "e vamos comentar na aula", "mesmo que pareça simples"],
    },
};

/** @param {() => number} next @param {string[]} list */
const pick = (next, list) => list[Math.floor(next() * list.length)];

/**
 * One invented sentence.
 *
 * @param {() => number} next
 * @param {string} language
 */
export function sentence(next, language) {
    const bank = BANKS[language];
    const parts = [];

    if (next() < 0.6) parts.push(pick(next, bank.open) + ",");
    parts.push(pick(next, bank.subject), pick(next, bank.verb), pick(next, bank.object));
    if (next() < 0.7) parts.push(pick(next, bank.tail));
    if (next() < 0.25) parts.push(pick(next, bank.tail));

    const text = parts.join(" ");

    return text.charAt(0).toUpperCase() + text.slice(1) + (next() < 0.12 ? "?" : ".");
}

/**
 * Timed segments of an invented lecture: sentences cut into pieces of 4 to 12
 * words at about 2.6 words per second, with a pause now and then.
 *
 * @param {number} seed
 * @param {string} language
 * @param {number} count - Segments.
 * @returns {{ start_ms: number, end_ms: number, text: string }[]}
 */
export function lecture(seed, language, count) {
    const next = random(seed);
    const segments = [];
    let at = 0;

    let stream = [];

    while (segments.length < count) {
        while (stream.length < 40) stream = stream.concat(sentence(next, language).split(" "));

        let size = Math.min(stream.length, 5 + Math.floor(next() * 13));
        const end = stream.slice(0, size).findIndex((word) => /[.?]$/u.test(word));

        if (end >= 3 && next() < 0.5) size = end + 1;

        const piece = stream.splice(0, size);
        const duration = Math.round(piece.length / 2.6 * 1000);

        segments.push({ start_ms: at, end_ms: at + duration, text: piece.join(" ") });
        at += duration + (next() < 0.15 ? 900 + Math.floor(next() * 600) : 120);
    }

    return segments;
}

/**
 * Invented document texts: paragraphs of one to four sentences.
 *
 * @param {number} seed
 * @param {string} language
 * @param {number} count
 */
export function texts(seed, language, count) {
    const next = random(seed);

    return Array.from({ length: count }, () => ({ text: Array.from({ length: 1 + Math.floor(next() * 4) }, () => sentence(next, language)).join(" ") }));
}

export const words = (text) => text.split(/\s+/u).filter(Boolean).length;
