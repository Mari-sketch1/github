import catalog from './catalog.json' with { type: 'json' };

export const GROUPS = catalog.groups;
export const DIRECTIONS = catalog.directions;
export const SOURCE_URL = catalog.source;
export const MODES = {
  daily: 'Каждый день', weekly: 'Дни недели', interval: 'Каждые N дней',
  monthly: 'Число месяца', quotaWeek: 'Несколько раз за неделю',
  quotaMonth: 'Несколько раз за месяц', event: 'По ситуации',
  reflection: 'Отметка за день', flexible: 'Без фиксированного дня', off: 'Отключено',
  linked: 'Связанные отметки', reference: 'Справочное'
};
export const PLAN_MODES = ['daily', 'weekly', 'interval', 'monthly', 'quotaWeek', 'quotaMonth'];
export const LABELS = {
  done: 'Выполнено', partial: 'Частично', missed: 'Не выполнено',
  na: 'Не применимо', empty: 'Не отмечено', unscheduled: 'Вне плана',
  off: 'Отключено', reference: 'Справочное'
};
export const REVIEW_LABELS = {
  done: 'Соблюдала', partial: 'Частично', missed: 'Не соблюдала',
  na: 'Не было ситуации', empty: 'Не отмечено'
};
export const CORE = ['p16.14', 'sadhana', 'asanas', 'p14.9', 'svadhyaya', 'kirtan', 'kaoshiki', 'duties'];
export const SERVICE = ['bhuta', 'seva_physical', 'seva_protect', 'seva_intellectual', 'seva_material', 'w.30'];
export const TEXT_LIMIT = 20000;
export const RULE_REVISION_DAY = '2026-12-27';
export const TRACKING_REVISION_DAY = '2026-12-29';
export const NO_FIXED_DAY = new Set(['p14.5', 'extra.3', 'seminar']);
export const TRACKING_SECTIONS = {
  daily: 'На каждый день', scheduled: 'По расписанию', event: 'По ситуации', flexible: 'Без срока', linked: 'Составные'
};
export const SHAOCA = 'p16.5';
export const SHAOCA_PRACTICES = { sadhana: 'Перед садханой', asanas: 'Перед асанами' };
export const SHAOCA_EVENTS = { meal: 'Перед приёмом пищи', sleep: 'Перед сном' };
export const EVENT_RULES = new Set(['p16.1', SHAOCA, 'p16.6', 'soc.9', 'soc.23', 'soc.29']);

// These source rules overlap semantically but describe different observations.
const separate = {
  'soc.15': 'reflection', 'p14.1': 'reflection', 'p14.7': 'reflection',
  'w.2': 'reflection', 'w.6': 'reflection', 'w.10': 'event', 'w.11': 'reflection',
  'w.16': 'reflection', 'w.19': 'event', 'w.24': 'reflection', 'w.27': 'reflection',
  'p16.7': 'event', 'p16.8': 'event', 'soc.30': 'event', 'soc.36': 'event', 'p14.11': 'event',
  'w.3': 'reflection', 'w.36': 'reflection',
  clean_clothes: 'daily'
};
const additionalRelated = {
  'p16.1': ['w.19'], 'p16.7': ['p16.8', 'soc.30', 'soc.36'],
  'yn.6': ['clean_clothes', 'clean_bed', 'clean_space'], 'sh.3': ['sh.5', 'w.11'], 'soc.6': ['p14.7'], 'w.29': ['seva_material']
};
const aliases = new Set(['p14.14', 'w.14', 'w.25', 'w.35', 'yn.9', 'pitri']);
const titles = {
  'sh.6': 'Милое и улыбчивое поведение', 'sh.9': 'Без критики, осуждения, клеветы и группизма',
  'sh.11': 'Признание ошибки и просьба о наказании', 'p16.2': 'Неприменимо для сестёр',
  'p16.3': 'Сохранение волос и ежедневный уход', 'p16.4': 'Плотно облегающее бельё и его ежедневная смена',
  'p16.7': 'Саттвичная пища', 'p16.8': 'Голодание по предписанной системе', 'p16.14': 'Клятвы',
  'soc.13': 'Не пользоваться чужими вещами', 'soc.27': 'Посещения и звонки до 21:00',
  'soc.33': 'Не подавать пищу левой рукой', 'p14.11': 'Нет садханы — нет приёма пищи',
  'p14.12': 'Защита от роскоши и сексуальной слабости', 'w.9': 'Спать только на твёрдом',
  'w.10': 'Просьба о наказании при ошибке', 'w.26': 'Не критиковать ни одну страну',
  'w.29': 'Предлагать за счёт сокращения своих расходов', 'w.31': 'Принимать страдания как награду',
  'extra.7': 'Увеличивать число симпатизирующих своим поведением'
};
const descriptions = {
  'p16.1': 'Одна отметка на каждый случай. Мытьё рук по социальной норме № 9 учитывается отдельно.',
  'p16.5': 'Отдельная отметка перед каждой садханой, асанами, каждым приёмом пищи и сном. Число приёмов пищи не задаётся.',
  'p16.6': 'Одна отметка при каждом купании или душе. Питри Джагья берёт статус из этой же записи.',
  'soc.9': 'Мытьё рук с мылом после каждого посещения туалета. Это отдельное действие после омовения.',
  'soc.23': 'Отмечайте наблюдения, когда возникала привычка положить пальцы в рот или грызть ногти.',
  'soc.29': 'Мытьё рук и ног перед каждым приёмом пищи. Учитывается отдельно от Вьяпака шаучи.'
};
function prepare(rule) {
  const links = separate[rule.id] ? [] : rule.id === 'yn.6' ? ['clean_body', 'clean_mind'] : rule.links;
  const mode = separate[rule.id] ?? rule.mode;
  return {
    ...rule, label: titles[rule.id] ?? rule.title, mode, links, unit: rule.unit ?? 'times',
    description: descriptions[rule.id], retired: rule.id === 'tandava',
    relationship: aliases.has(rule.id) ? 'same_action' : 'component',
    related: [...(separate[rule.id] ? rule.links : []), ...(additionalRelated[rule.id] ?? [])]
  };
}
export const RULES = catalog.rules.map(prepare);
export const SUBTASKS = catalog.subtasks.map(prepare);
export const TASKS = [...RULES, ...SUBTASKS];
export const BY_ID = Object.freeze(Object.assign(Object.create(null), Object.fromEntries(TASKS.map(task => [task.id, task]))));
export const RECORDABLE = TASKS.filter(task => !['linked', 'reference'].includes(task.mode));
export function canonicalLeaves(id) {
  const task = BY_ID[id];
  if (!task || task.mode === 'reference') return [];
  return task.mode === 'linked' ? [...new Set(task.links.flatMap(canonicalLeaves))] : [id];
}

export const QUESTS = {
  reflection: { name: 'Пять вечеров самоанализа', description: 'Завершить день 5 раз за неделю', goal: 5 },
  study: { name: 'Неделя философии', description: 'Выполнить план по свадхьяе', goal: 1 },
  review: { name: 'Взгляд на неделю', description: 'Записать недельный итог', goal: 1 }
};
export const POINTS = { task: 5, day: 10, review: 20, quest: 30, levelSize: 100, maxLevel: 100 };
