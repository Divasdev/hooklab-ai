import type { CreatorGoal, CreatorType } from '../types/creator';

/** Wording for the setup questions. Order matters: common types come first. */
export const creatorLabels: Record<CreatorType, string> = {
  travel: 'Travel',
  food: 'Food and cooking',
  fitness: 'Fitness',
  education: 'Education and exams',
  finance: 'Money and finance',
  tech: 'Tech and gadgets',
  beauty: 'Fashion and beauty',
  gaming: 'Gaming',
  comedy: 'Comedy',
  family: 'Family and parenting',
  business: 'My business',
  lifestyle: 'Daily life vlogs',
  other: 'Something else',
};

/** "for a travel creator", used in sentences. */
export const creatorNouns: Record<CreatorType, string> = {
  travel: 'travel creator',
  food: 'food creator',
  fitness: 'fitness creator',
  education: 'education creator',
  finance: 'finance creator',
  tech: 'tech creator',
  beauty: 'fashion and beauty creator',
  gaming: 'gaming creator',
  comedy: 'comedy creator',
  family: 'family creator',
  business: 'business owner',
  lifestyle: 'lifestyle vlogger',
  other: 'creator',
};

export const nicheExamples: Record<CreatorType, string[]> = {
  travel: [
    'Budget trips',
    'Solo travel',
    'Weekend trips by bus',
    'Hill stations',
  ],
  food: ['Home cooking', 'Street food', 'Hostel recipes', 'Baking'],
  fitness: ['Home workouts', 'Weight training', 'Yoga', 'Running'],
  education: ['UPSC prep', 'Class 10 maths', 'Spoken English', 'Coding basics'],
  finance: ['Saving on a salary', 'Credit cards', 'Money for students'],
  tech: ['Budget phones', 'Laptop setups', 'Useful apps'],
  beauty: ['Thrift outfits', 'Everyday makeup', 'Skincare basics', 'Menswear'],
  gaming: ['BGMI', 'Mobile games', 'PC on a budget'],
  comedy: ['Office life', 'Indian parents', 'College life'],
  family: ['Life with a toddler', 'Lunchbox ideas', 'Working parents'],
  business: ['Home bakery', 'Clothing store', 'Freelance design'],
  lifestyle: ['Moving to a new city', 'Student life', 'Slow living'],
  other: ['Gardening', 'Bikes', 'Book reviews', 'Farming'],
};

/** Something to type into the "what's happening today" field. */
export const focusExamples: Record<CreatorType, string> = {
  travel: "I'm in Jaipur until Sunday",
  food: 'I have paneer, bread and 20 minutes',
  fitness: 'My gym is closed this week',
  education: 'Mock test results came out today',
  finance: 'Salary day is tomorrow',
  tech: 'I just got a new phone',
  beauty: 'A cousin is getting married on Saturday',
  gaming: 'I reached a new rank last night',
  comedy: 'My whole family is visiting',
  family: 'School holidays start this week',
  business: 'A big order goes out today',
  lifestyle: "I'm shifting rooms this weekend",
  other: 'What are you doing or seeing this week?',
};

export const chatStarters: Record<CreatorType, string[]> = {
  travel: [
    'I have 40 clips from one trip. What do I post first?',
    'How do I show costs without it getting boring?',
    'Write a 30 second script for my last trip',
  ],
  food: [
    'How do I film cooking alone in a small kitchen?',
    'Give me a first line for a dal recipe',
    'What should I post when I have no time to cook?',
  ],
  fitness: [
    'How do I correct a common mistake without sounding rude?',
    'Plan one gym session that gives me 3 videos',
    'Write a 30 second script about warming up',
  ],
  education: [
    'How do I explain a hard topic in 40 seconds?',
    'What can I post the week before exams?',
    'Turn one chapter into 5 short videos',
  ],
  finance: [
    'How do I talk about saving without sounding like a lecture?',
    'Write a 30 second script about credit card bills',
    'What can I show on screen instead of only talking?',
  ],
  tech: [
    'How do I review a phone without fancy gear?',
    'Give me 3 openings for an app I like',
    'What should I show in the first second?',
  ],
  beauty: [
    'Film one outfit 3 ways: what shots do I need?',
    'Write a first line for a thrift haul',
    'How do I say a product is sponsored and still sound natural?',
  ],
  gaming: [
    'How do I make a clip interesting for people who do not play?',
    'Write a first line for a clutch moment',
    'What can I post on days I do not play?',
  ],
  comedy: [
    'Turn "my mother answers a scam call" into a sketch',
    'How do I play two characters alone?',
    'This joke takes too long to start. How do I cut it?',
  ],
  family: [
    'How do I make videos without showing my child’s face?',
    'Write a 30 second script about a bad morning',
    'What can I film in 10 minutes?',
  ],
  business: [
    'What can I film in my shop today?',
    'How do I show prices without losing people?',
    'Turn a customer question into a video',
  ],
  lifestyle: [
    'My days feel boring. What is worth filming?',
    'Write an opening for a normal Monday',
    'How do I film in public without feeling awkward?',
  ],
  other: [
    'What are 3 videos only I could make?',
    'Write a 30 second script about how I started',
    'How do I film alone with just a phone?',
  ],
};

export const goalLabels: Record<CreatorGoal, { name: string; detail: string }> =
  {
    start: {
      name: 'Post regularly',
      detail: 'Quick videos I can keep up with',
    },
    grow: { name: 'Reach new people', detail: 'Videos strangers understand' },
    trust: {
      name: 'Build loyal viewers',
      detail: 'More of me and my judgement',
    },
    earn: {
      name: 'Get clients or brands',
      detail: 'Videos that prove my skill',
    },
  };
