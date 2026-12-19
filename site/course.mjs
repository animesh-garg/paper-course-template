// Course website manifest rendered into dist/index.html by `node scripts/build-site.mjs`.
// Edit this file to customize the syllabus, lectures, readings, homework, and grading.
// Works standalone with zero npm dependencies (link PDFs, notes, or external slides via
// `slides:`), or alongside Slidev decks using `slidev-theme-paper` (L01.md, L02.md, ...).

export default {
  course: 'CS 1010',
  slug: 'cs-1010',
  mark: 'CS',
  title: 'Foundations of Intelligent Systems',
  place: 'University Name, Spring 2027',
  instructor: { name: 'Instructor Name', url: 'https://example.edu/~instructor' },

  lead: 'How can a program choose good actions under uncertainty? Students build systems '
    + 'that search, learn from data, and reason with partial information.',

  sections: ['Mon/Wed', 'Tue/Thu'],
  sectionTimes: ['12:30 pm', '2:00 pm'],

  overview: 'This course covers search, sequential decision making, statistical learning, and '
    + 'probabilistic reasoning through weekly lectures, coding assignments, and interactive demos.',

  syllabus: [
    {
      label: 'Prerequisites',
      text: 'Data structures, linear algebra, and basic probability.',
    },
    {
      label: 'Readings',
      items: [
        { text: 'Russell & Norvig, Artificial Intelligence: A Modern Approach (4th ed.)', url: 'https://aima.cs.berkeley.edu/' },
        { text: 'Sutton & Barto, Reinforcement Learning: An Introduction (2nd ed.)', url: 'http://incompleteideas.net/book/the-book-2nd.html' },
      ],
    },
    {
      label: 'Office hours',
      text: 'Instructor: Wednesdays 2:00 to 3:30 pm. Teaching assistants: daily schedule posted on the course forum.',
    },
  ],

  lecturesHint: 'Click any lecture row to view its guiding question, readings, and links. Choose a section above to display calendar dates.',

  homework: [
    { name: 'Homework 1: Search', release: 'L02', due: 'L04' },
    { name: 'Homework 2: MDPs', release: 'L04', due: 'L05', dueAt: { date: ['2027-02-08', '2027-02-09'], time: '11:59 pm' } },
  ],

  events: [
    { after: 'L03', title: 'Project proposal due', dates: ['2027-01-25', '2027-01-26'], text: 'One-page problem statement submitted online.' },
  ],

  parts: [
    {
      name: 'Part I',
      title: 'Planning and Decisions',
      groups: [
        {
          label: 'Module 1',
          title: 'Search and Heuristics',
          color: 'blue',
          lectures: [
            {
              id: 'L01',
              title: 'Agents and Problem Formulation',
              dates: ['2027-01-11', '2027-01-12'],
              topics: 'State spaces, objectives, reflex versus planning agents',
              question: 'When does a simple reflex rule fail, and what must an agent represent instead?',
              fact: 'Even a small discrete environment grows combinatorially once an agent tracks multiple objects or uncertain outcomes.',
              reading: 'Russell & Norvig, ch. 1–2',
            },
            {
              id: 'L02',
              title: 'Uniform-Cost Search and A*',
              dates: ['2027-01-13', '2027-01-14'],
              topics: 'Graph search, priority frontiers, admissibility, consistency',
              question: 'How can a heuristic cut the search tree without sacrificing optimality?',
              fact: 'An admissible heuristic never overestimates the remaining cost, keeping the optimal path ahead of every suboptimal goal.',
              reading: 'Russell & Norvig, ch. 3.4–3.6',
              slides: 'https://animesh-garg.github.io/slidev-theme-paper/',
              notes: 'https://aima.cs.berkeley.edu/',
            },
            {
              id: 'L03',
              title: 'Constraint Satisfaction and Local Search',
              dates: ['2027-01-20', '2027-01-21'],
              topics: 'Arc consistency, backtracking inference, simulated annealing',
              question: 'How do we solve large structured problems when path history does not matter?',
              fact: 'Propagating local constraints before branching eliminates large regions of infeasible assignments early.',
              reading: 'Russell & Norvig, ch. 4 & 6',
            },
          ],
        },
        {
          label: 'Module 2',
          title: 'Decisions Under Uncertainty',
          color: 'teal',
          lectures: [
            {
              id: 'L04',
              title: 'Markov Decision Processes and Value Iteration',
              dates: ['2027-01-27', '2027-01-28'],
              topics: 'Bellman equations, contraction mapping, discounted return',
              question: 'How should an agent plan when every action can have stochastic outcomes?',
              fact: 'Repeated Bellman backups contract the error in the value table geometrically at each sweep.',
              reading: 'Sutton & Barto, ch. 3–4',
            },
            {
              id: 'L05',
              title: 'Reinforcement Learning and Temporal Difference',
              dates: ['2027-02-01', '2027-02-02'],
              topics: 'Exploration, TD(0), Q-learning, SARSA',
              question: 'How can an agent improve its policy when transition probabilities are unknown?',
              fact: 'Bootstrapping from the next state estimate lets an agent learn online after every single transition.',
              reading: 'Sutton & Barto, ch. 6',
            },
          ],
        },
      ],
    },
  ],

  // Optional browser interactives placed under worlds/<name>/view.js.
  // Leave empty for a pure static syllabus and slides site.
  plays: {},
  interactivesHint: 'Small browser labs linked to the lectures.',
  interactivesAll: 'Browse all interactives',

  grading: {
    note: 'Grades are based on assignments, exams, and a final project.',
    items: [
      { lead: '45%', text: 'Programming assignments (best 4 of 5 counted).' },
      { lead: '25%', text: 'Midterm exam.' },
      { lead: '30%', text: 'Final project and presentation.' },
    ],
  },
}
