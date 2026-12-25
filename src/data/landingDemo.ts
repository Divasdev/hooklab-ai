import { accountsAvailable } from '../config/supabase';
import type { HookFramework, HookLanguage } from '../types/hooks';

/**
 * Hand-written sample content for the home page. It shows the shape of real
 * output without calling the AI model, and is labelled as an example on screen.
 * Keep every sample hook inside the five-second window: the strip shows it.
 */
export const demoIdea =
  'I tracked every rupee I spent for 30 days. Chai and food delivery were eating 40% of my salary.';

export interface DemoHook {
  framework: HookFramework;
  text: Record<HookLanguage, string>;
  onScreen: Record<HookLanguage, string>;
  visual: Record<HookLanguage, string>;
}

export const demoHooks: DemoHook[] = [
  {
    framework: 'CURIOSITY GAP',
    text: {
      English: 'I tracked every rupee for 30 days. One habit ate 40%.',
      Hinglish: '30 din har rupaya track kiya. Ek aadat 40% kha gayi.',
      Hindi: '30 दिन हर रुपया ट्रैक किया। एक आदत 40% खा गई।',
    },
    onScreen: {
      English: '40% OF MY SALARY. GONE.',
      Hinglish: '40% SALARY. GAYAB.',
      Hindi: '40% सैलरी. ग़ायब.',
    },
    visual: {
      English: 'Thumb scrolling through a month of UPI payments.',
      Hinglish: 'Phone par mahine bhar ke UPI payments scroll ho rahe hain.',
      Hindi: 'फ़ोन पर महीने भर के UPI पेमेंट स्क्रॉल हो रहे हैं।',
    },
  },
  {
    framework: 'BOLD CLAIM',
    text: {
      English: "Your salary isn't the problem. Your ₹200 orders are.",
      Hinglish: 'Problem salary nahi hai. Problem woh ₹200 wale orders hain.',
      Hindi: 'दिक्कत सैलरी नहीं है। दिक्कत वो ₹200 वाले ऑर्डर हैं।',
    },
    onScreen: {
      English: "IT'S THE ₹200 ORDERS",
      Hinglish: 'GALTI ₹200 WALE ORDERS KI HAI',
      Hindi: 'ग़लती ₹200 वाले ऑर्डर की है',
    },
    visual: {
      English: 'A week of delivery bags stacked on a desk.',
      Hinglish: 'Desk par hafte bhar ke delivery bags ka dher.',
      Hindi: 'डेस्क पर हफ़्ते भर के डिलीवरी बैग का ढेर।',
    },
  },
  {
    framework: 'STAT SHOCK',
    text: {
      English: '40% of my salary went to chai and food delivery.',
      Hinglish: 'Meri 40% salary chai aur food delivery mein ja rahi thi.',
      Hindi: 'मेरी 40% सैलरी चाय और फ़ूड डिलीवरी में जा रही थी।',
    },
    onScreen: {
      English: '40% → CHAI + DELIVERY',
      Hinglish: '40% → CHAI + DELIVERY',
      Hindi: '40% → चाय + डिलीवरी',
    },
    visual: {
      English: 'Bank statement with two rows highlighted.',
      Hinglish: 'Bank statement, do rows highlight ki hui.',
      Hindi: 'बैंक स्टेटमेंट, दो लाइनें हाइलाइट की हुई।',
    },
  },
  {
    framework: 'QUESTION HOOK',
    text: {
      English: "Do you actually know where last month's salary went?",
      Hinglish: 'Sach batao, pichhle mahine ki salary gayi kahan?',
      Hindi: 'सच बताइए, पिछले महीने की सैलरी गई कहाँ?',
    },
    onScreen: {
      English: 'WHERE DID IT GO?',
      Hinglish: 'SALARY GAYI KAHAN?',
      Hindi: 'सैलरी गई कहाँ?',
    },
    visual: {
      English: 'An empty wallet opening towards the camera.',
      Hinglish: 'Khaali wallet camera ki taraf khulta hai.',
      Hindi: 'ख़ाली बटुआ कैमरे की तरफ़ खुलता है।',
    },
  },
  {
    framework: 'STORY OPEN',
    text: {
      English: 'Day 30. I opened my bank app and felt sick.',
      Hinglish: 'Day 30. Bank app khola aur dil baith gaya.',
      Hindi: 'दिन 30। बैंक ऐप खोला और दिल बैठ गया।',
    },
    onScreen: {
      English: 'DAY 30',
      Hinglish: 'DAY 30',
      Hindi: 'दिन 30',
    },
    visual: {
      English: 'Close-up of a thumb hovering over the bank app.',
      Hinglish: 'Bank app ke upar ruka hua angutha, close-up.',
      Hindi: 'बैंक ऐप के ऊपर रुका हुआ अंगूठा, क्लोज़-अप।',
    },
  },
];

export const languageLabels: Record<HookLanguage, string> = {
  English: 'English',
  Hinglish: 'Hinglish',
  Hindi: 'हिन्दी',
};

export const roastSample = {
  hook: "In this video I'll share my top tips for productivity.",
  grade: 'D',
  bullets: [
    'Opens with "In this video", which viewers have learned to skip.',
    '"Top tips" could be any video. Nothing here is specific to yours.',
    'No reason to stay past the second second.',
  ],
  biggestFix: 'Open with the one result those tips produced.',
};

export const compareSample = {
  hookA: 'It started with a single cold email at 2 AM on a Tuesday.',
  hookB: 'Cold email is dead. Here is what replaced it.',
  winner: 'B' as const,
  confidence: 78,
  reason:
    'B makes a claim the viewer wants settled in its first four words. A needs a full sentence before anything is at stake.',
};

export const faqs = [
  {
    question: 'Is it really free?',
    answer:
      'Yes. You get a daily allowance without an account or a card. It resets every day at midnight UTC, which is 5:30 am in India. The calendar and planning a week from your own scripts and ideas are free too. My Voice, and new ideas for the free places in your week, are part of Pro.',
  },
  {
    question: 'Why not just ask ChatGPT?',
    answer:
      "You can, and for a one-off it works well. HookLab remembers what you make, so you don't explain yourself every time. Its ideas come with shots, its hooks are checked against five or eight seconds of speaking time, and it points out numbers you never gave it.",
  },
  {
    question: 'Does it know what is trending today?',
    answer:
      "No, and it won't pretend to. Ideas come from what you make and what is happening around you, not from live trend data. Always check facts, dates and prices before you post.",
  },
  {
    question: 'Which languages does it write?',
    answer:
      'English, Hinglish and Hindi. Choose one when you start and change it whenever you like. You can type in any of them.',
  },
  {
    question: 'Do you keep my scripts?',
    answer: accountsAvailable
      ? "Only if you sign up. Without an account, your text goes to an AI model (Google's Gemini) to get an answer, HookLab doesn't store it, and your ideas, hooks and results stay in your browser. With an account, your projects, scripts, plan, saved ideas and hooks, and history are stored so you can open them on any device. You can switch history off, download everything, or delete what you saved."
      : "No. Your text goes to an AI model (Google's Gemini) to get an answer, and HookLab doesn't store it. Your profile, ideas, hooks and results stay in your browser. You can save them to a backup file or delete them all on the You page.",
  },
  ...(accountsAvailable
    ? [
        {
          question: 'Do I need an account?',
          answer:
            'No. Ideas, hooks, Roast, Compare and Ask all work without one. A free account adds projects, Creator DNA, and scripts, a plan, ideas, saved hooks and history that follow you to every device. You can bring along what you already made.',
        },
      ]
    : []),
  {
    question: 'Will this make my video go viral?',
    answer:
      'Nobody can promise that. A stronger opening gives a video a better chance of being watched, but the scores you see are AI estimates, not predictions of views or retention.',
  },
  {
    question: 'What happens when I reach the daily limit?',
    answer:
      'You can still copy, save, practise and export everything you already made. New ones come back when the allowance resets.',
  },
];
