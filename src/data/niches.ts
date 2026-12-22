import type { CreatorType } from '../types/creator';
import type { HookLanguage } from '../types/hooks';

/**
 * Hand-written pages for the most common creator types. They show the kind of
 * idea HookLab gives, and are useful on their own. "___" marks a real detail
 * only the creator has: an example must never teach people to invent one.
 */
export interface NicheIdea {
  title: string;
  hook: string;
  shots: string[];
  youAdd: string;
}

export interface NicheHook {
  text: string;
  language: HookLanguage;
  why: string;
}

export interface Niche {
  type: CreatorType;
  slug: string;
  /** Used in links: "Ideas for travel creators". */
  who: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  ideas: [NicheIdea, NicheIdea, NicheIdea];
  hooks: NicheHook[];
  habits: Array<{ name: string; detail: string }>;
}

export const niches: Niche[] = [
  {
    type: 'travel',
    slug: 'travel',
    who: 'travel creators',
    title: 'Travel Reel Ideas and Hooks for Indian Creators – HookLab.AI',
    description:
      'Travel video ideas you can film on your next trip, with first lines in English, Hinglish and Hindi and a shot list for each. Free, no sign-up.',
    heading: 'Travel video ideas you can film on this trip',
    intro:
      'Pretty clips get a like. A real price, a wrong turn or an honest “skip this” gets saved and sent to the friend who is planning the same trip.',
    ideas: [
      {
        title: 'What one night here really cost me',
        hook: 'Everyone says this place is cheap. Here is my actual bill.',
        shots: [
          'Bus or train ticket in your hand',
          'The hostel desk while you pay',
          'Your plate with the menu board behind it',
          'You adding it all up at night',
        ],
        youAdd: 'every price, from your own receipts',
      },
      {
        title: 'I asked a local where they eat',
        hook: 'I asked my auto driver where he eats lunch, not where tourists eat.',
        shots: [
          'The question, asked on camera with permission',
          'Walking in, one take',
          'First bite and your honest face',
        ],
        youAdd: 'the name of the place and what you ordered',
      },
      {
        title: 'The famous spot I would skip',
        hook: 'I waited in this line so you don’t have to.',
        shots: [
          'The crowd, from the back',
          'What you actually see at the front',
          'The quieter place you went to next',
        ],
        youAdd: 'how long you waited, and where you went instead',
      },
    ],
    hooks: [
      {
        text: 'This is the bus I should not have taken.',
        language: 'English',
        why: 'Something already went wrong, and the viewer wants to know what.',
      },
      {
        text: 'Hotel wale ne ek baat chhupayi thi.',
        language: 'Hinglish',
        why: 'A secret with a real person behind it.',
      },
      {
        text: 'पहाड़ों में रात आठ बजे सब बंद। अब क्या खाएँ?',
        language: 'Hindi',
        why: 'A small problem everyone on that trip will have.',
      },
      {
        text: 'I packed for summer. It is 4 degrees.',
        language: 'English',
        why: 'The mistake is clear in two seconds, even with the sound off.',
      },
    ],
    habits: [
      {
        name: 'Film the boring parts',
        detail:
          'Tickets, menus, room doors and bills are the proof. You cannot go back for them.',
      },
      {
        name: 'Say the price early',
        detail:
          'If the video is about cost, the number belongs in the first two seconds.',
      },
      {
        name: 'One trip, many videos',
        detail:
          'The cost, the mistake, the food, the thing to skip: that is four videos from one weekend.',
      },
    ],
  },
  {
    type: 'food',
    slug: 'food',
    who: 'food creators',
    title: 'Food and Cooking Reel Ideas and Hooks – HookLab.AI',
    description:
      'Cooking and street food video ideas with first lines in English, Hinglish and Hindi, plus the shots to film. Made for small kitchens. Free, no sign-up.',
    heading: 'Cooking video ideas for a normal kitchen',
    intro:
      'People have seen the finished plate. Show them the moment it nearly went wrong, the swap that saved it, or the thing your mother does without measuring.',
    ideas: [
      {
        title: 'The step everyone skips',
        hook: 'Your paneer goes hard because of the last two minutes.',
        shots: [
          'Hard paneer being pressed with a spoon',
          'The step, close up, in real time',
          'The same spoon test on the good batch',
        ],
        youAdd: 'the exact time and heat that work on your stove',
      },
      {
        title: 'Dinner from what is left in the fridge',
        hook: 'Two potatoes, old bread, no cream. Watch this.',
        shots: [
          'Fridge door opening on almost nothing',
          'Everything you have, on one plate',
          'The first bite, no music',
        ],
        youAdd: 'what was really in your fridge',
      },
      {
        title: 'My mother makes it without measuring',
        hook: 'I asked my mother “how much salt?” and she laughed.',
        shots: [
          'Her hand taking the salt',
          'You weighing that pinch on a scale',
          'Both of you tasting it',
        ],
        youAdd: 'her real answer, in her words',
      },
    ],
    hooks: [
      {
        text: 'I burned this twice before it worked.',
        language: 'English',
        why: 'An honest failure makes the third try worth watching.',
      },
      {
        text: 'Dal mein tadka last mein nahi, abhi daalo.',
        language: 'Hinglish',
        why: 'A direct instruction that goes against habit.',
      },
      {
        text: 'हॉस्टल में गैस नहीं है। केतली तो है।',
        language: 'Hindi',
        why: 'A limit first, then the way around it.',
      },
      {
        text: 'Stop washing your mushrooms like this.',
        language: 'English',
        why: 'The viewer checks whether they do it wrong.',
      },
    ],
    habits: [
      {
        name: 'Start with heat or a knife',
        detail:
          'Movement and sound in the first frame. The empty counter can wait.',
      },
      {
        name: 'Say why, not only what',
        detail:
          '“Low heat, or the milk splits” is worth more than “cook on low heat”.',
      },
      {
        name: 'Put the amounts in the caption',
        detail:
          'It keeps the video short, and gives people a reason to save it.',
      },
    ],
  },
  {
    type: 'fitness',
    slug: 'fitness',
    who: 'fitness creators',
    title:
      'Fitness Reel Ideas and Hooks for Trainers and Creators – HookLab.AI',
    description:
      'Workout and training video ideas with first lines in English, Hinglish and Hindi and a shot list. No miracle claims. Free, no sign-up.',
    heading: 'Fitness video ideas without the shouting',
    intro:
      'Viewers scroll past perfect bodies all day. They stop for the mistake they make themselves, shown clearly and fixed kindly.',
    ideas: [
      {
        title: 'Why your squat feels wrong',
        hook: 'If your heels lift, this one is for you.',
        shots: [
          'Side view, heels lifting',
          'Close-up of the foot',
          'The fix, same angle, side by side',
        ],
        youAdd: 'the cue you really use with beginners',
      },
      {
        title: 'My worst gym day this month',
        hook: 'I nearly went home after the warm-up.',
        shots: [
          'You sitting on the bench, not lifting',
          'The lighter weight you picked instead',
          'What you managed in the end',
        ],
        youAdd: 'what you planned and what you actually did',
      },
      {
        title: 'One bag, whole workout',
        hook: 'No gym today. I have a school bag and some books.',
        shots: [
          'Books going into the bag',
          'Three movements, front and side',
          'The bag on a kitchen scale',
        ],
        youAdd: 'the weight of your bag and how many rounds you did',
      },
    ],
    hooks: [
      {
        text: 'You are not weak. Your setup is.',
        language: 'English',
        why: 'It takes the blame away and promises something fixable.',
      },
      {
        text: 'Plank mein kamar gir rahi hai? Yeh karo.',
        language: 'Hinglish',
        why: 'Names one exact problem, then goes straight to the fix.',
      },
      {
        text: 'पहले हफ़्ते में सब यही ग़लती करते हैं।',
        language: 'Hindi',
        why: 'A beginner wants to know if they are doing it too.',
      },
      {
        text: 'This is what my third month looks like. Not much, right?',
        language: 'English',
        why: 'Honest progress stands out between dramatic befores and afters.',
      },
    ],
    habits: [
      {
        name: 'Show wrong and right from the same angle',
        detail: 'The eye finds the difference before you explain it.',
      },
      {
        name: 'Stay inside what you know',
        detail:
          'Pain, illness and diets for a condition belong with a doctor. Say so on camera.',
      },
      {
        name: 'One cue per video',
        detail: 'Nobody remembers five. One good cue gets tried today.',
      },
    ],
  },
  {
    type: 'education',
    slug: 'education',
    who: 'teachers and study creators',
    title: 'Study and Teaching Reel Ideas and Hooks – HookLab.AI',
    description:
      'Video ideas for teachers, exam prep and study creators, with first lines in English, Hinglish and Hindi. Free, no sign-up.',
    heading: 'Teaching video ideas that survive the first five seconds',
    intro:
      'A lesson starts with a definition. A short video starts with the mistake, the question or the shortcut, and teaches on the way.',
    ideas: [
      {
        title: 'The question half my class gets wrong',
        hook: 'Pause here. What is your answer?',
        shots: [
          'The question, large, alone on screen',
          'Three seconds of silence',
          'The wrong step, crossed out by hand',
        ],
        youAdd: 'a real question your students get wrong',
      },
      {
        title: 'One chapter, one page',
        hook: 'This whole chapter is one drawing.',
        shots: [
          'The thick chapter, flipped fast',
          'Your hand drawing the page',
          'The finished page held still, long enough to save',
        ],
        youAdd: 'the chapter your students fear most',
      },
      {
        title: 'What I would do with 30 days left',
        hook: '30 days left. I would drop these two topics first.',
        shots: [
          'A calendar with the day marked',
          'Two topics crossed out, with your reason',
          'The plan for this week only',
        ],
        youAdd: 'the exam, and your honest reason for each topic',
      },
    ],
    hooks: [
      {
        text: 'Your teacher never told you why this formula works.',
        language: 'English',
        why: 'Opens a gap that the lesson then closes.',
      },
      {
        text: 'Ratta mat maaro. Yeh dekho.',
        language: 'Hinglish',
        why: 'A command every student has wanted to hear.',
      },
      {
        text: 'यह सवाल आसान है। इसीलिए सब ग़लत करते हैं।',
        language: 'Hindi',
        why: 'A small contradiction that needs an answer.',
      },
      {
        text: 'I failed this paper once. Here is what I changed.',
        language: 'English',
        why: 'Advice from someone who has been there.',
      },
    ],
    habits: [
      {
        name: 'Question first, theory second',
        detail: 'Let people get it wrong. Then they want the explanation.',
      },
      {
        name: 'Write big',
        detail:
          'If it cannot be read on a phone at arm’s length, it is not there.',
      },
      {
        name: 'Check facts against the source',
        detail:
          'Dates, cut-offs and syllabus changes come from the official notice, never from an AI.',
      },
    ],
  },
  {
    type: 'finance',
    slug: 'finance',
    who: 'money creators',
    title: 'Personal Finance Reel Ideas and Hooks – HookLab.AI',
    description:
      'Honest money video ideas for Indian creators, with first lines in English, Hinglish and Hindi. No get-rich promises. Free, no sign-up.',
    heading: 'Money video ideas people can trust',
    intro:
      'The feed is full of people promising returns. Show your own numbers, a real bill or a mistake you paid for, and you are already different.',
    ideas: [
      {
        title: 'I read my credit card bill out loud',
        hook: 'I paid the minimum due once. Look at this line.',
        shots: [
          'The bill, private details covered',
          'Your finger on the interest line',
          'What you do now, on your phone',
        ],
        youAdd: 'the real amount from your own bill',
      },
      {
        title: 'Where my salary went this month',
        hook: 'I thought it was rent. It was not rent.',
        shots: [
          'Scrolling through a month of payments',
          'Three piles: need, want, no idea',
          'The one thing you are changing',
        ],
        youAdd: 'your own three totals',
      },
      {
        title: 'The fee nobody mentions',
        hook: 'They told me it was free. Page four says something else.',
        shots: [
          'The advert with the big promise',
          'The page with the small print, zoomed in',
          'What it costs, written by hand',
        ],
        youAdd: 'the document and page, so people can check',
      },
    ],
    hooks: [
      {
        text: 'I made this money mistake at 22.',
        language: 'English',
        why: 'A confession is easier to hear than a lecture.',
      },
      {
        text: 'EMI chhoti lagti hai. Total dekho.',
        language: 'Hinglish',
        why: 'Two short lines that turn a feeling into a sum.',
      },
      {
        text: 'सैलरी आई, और दस तारीख़ तक ख़त्म?',
        language: 'Hindi',
        why: 'The viewer answers yes before you say anything else.',
      },
      {
        text: 'Before you sign, ask them this one question.',
        language: 'English',
        why: 'Useful today, and easy to send to someone.',
      },
    ],
    habits: [
      {
        name: 'Use your own numbers',
        detail: 'A real small number beats an impressive made-up one.',
      },
      {
        name: 'Teach, do not tip',
        detail:
          'Telling people which share to buy can need a SEBI registration. Explaining how a fee works does not promise anything.',
      },
      {
        name: 'Say what you earn from it',
        detail: 'If a link pays you, say so before people tap it.',
      },
    ],
  },
  {
    type: 'tech',
    slug: 'tech',
    who: 'tech creators',
    title: 'Tech and Gadget Reel Ideas and Hooks – HookLab.AI',
    description:
      'Phone, laptop and app video ideas with first lines in English, Hinglish and Hindi, and shots you can film at your desk. Free, no sign-up.',
    heading: 'Tech video ideas you can film at your desk',
    intro:
      'Spec sheets are everywhere. What the phone is like after three weeks, or the setting that fixed your battery, is not.',
    ideas: [
      {
        title: 'Three weeks later, honestly',
        hook: 'I liked this phone for exactly nine days.',
        shots: [
          'The phone as it looks today, scratches included',
          'The thing that annoys you, happening live',
          'Who should still buy it',
        ],
        youAdd: 'the real day it started to annoy you, and why',
      },
      {
        title: 'The setting that was on by default',
        hook: 'This was on, and I never turned it on.',
        shots: [
          'Screen recording, finger circling the switch',
          'Before and after, same screen',
          'The path to it, slow enough to follow',
        ],
        youAdd: 'your phone model and version, because menus differ',
      },
      {
        title: 'My desk cost less than your chair',
        hook: 'Nothing on this desk is new.',
        shots: [
          'The whole desk, one wide shot',
          'Each thing with what you paid',
          'The one thing you would replace',
        ],
        youAdd: 'where you bought each thing and for how much',
      },
    ],
    hooks: [
      {
        text: 'Do not update your phone before watching this.',
        language: 'English',
        why: 'Only use it if the video really gives a reason.',
      },
      {
        text: 'Yeh app free hai, par ek catch hai.',
        language: 'Hinglish',
        why: 'The catch is the reason to stay.',
      },
      {
        text: 'फ़ोन धीमा नहीं है। यह चीज़ धीमी है।',
        language: 'Hindi',
        why: 'Moves the blame somewhere unexpected.',
      },
      {
        text: 'I returned it. Here is the reason.',
        language: 'English',
        why: 'The ending comes first, the story follows.',
      },
    ],
    habits: [
      {
        name: 'Show it happening',
        detail:
          'A lagging screen on camera is worth more than the word “laggy”.',
      },
      {
        name: 'Say how long you used it',
        detail: '“One evening” and “two months” are different reviews.',
      },
      {
        name: 'Check prices the day you post',
        detail: 'They change weekly, and the comments will notice.',
      },
    ],
  },
];

export const findNiche = (slug: string | undefined): Niche | undefined =>
  niches.find((niche) => niche.slug === slug);
