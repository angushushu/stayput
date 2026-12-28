/** What we tell people about the models. The versions the site loads are fixed in src/workers/. */
export interface Model {
  id: string;
  name: string;
  maker: string;
  released: string;
  /** Download size of the model itself, without the runtime of 4 to 7 MB. */
  size: string;
  license: string;
  source: string;
  tool: string;
  choice: 'Best' | 'Small';
  explanation: string;
  goodAt: string;
  weakAt: string;
  /** What happened when we ran it on this site. */
  tested: string;
}

export const LAST_TESTED = '27 December 2026';

export const MODELS: readonly Model[] = [
  {
    id: 'pp-ocrv6', name: 'PP-OCRv6 Small', maker: 'PaddlePaddle (Baidu)', released: 'June 2026', size: '38 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx', choice: 'Best', tool: 'image-to-text',
    explanation: 'One model finds the lines of text and another reads them. A third checks which way up the page is.',
    goodAt: 'Print and neat handwriting in about 50 languages, including Chinese and Japanese.',
    weakAt: 'Arabic and Cyrillic scripts, maths and messy handwriting.',
    tested: 'It read a page tilted by 15 degrees and a page in a handwriting font without a mistake. The small model could not read the first and made mistakes in the second.',
  },
  {
    id: 'indra-tiny', name: 'Indra Tiny', maker: 'Datalab', released: 'December 2026', size: '0.5 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/datalab-to/indra-tiny', choice: 'Small', tool: 'image-to-text',
    explanation: 'Three very small models work in turn: one finds the lines of text, one checks which way up the page is, and one reads each line.',
    goodAt: 'Clear printed text in the Latin alphabet.',
    weakAt: 'Handwriting, maths, and scripts such as Chinese or Arabic.',
    tested: 'It read every item and price on our sample receipt correctly, but not the exact spacing between columns.',
  },
  {
    id: 'cohere-transcribe-2-nano', name: 'Cohere Transcribe 2 Nano', maker: 'Cohere', released: 'December 2026', size: '373 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano', choice: 'Best', tool: 'speech-to-text',
    explanation: 'It writes the words it hears, then works out when each one was said. That gives subtitles their timing.',
    goodAt: 'Accurate text in 14 languages, with exact times.',
    weakAt: 'Languages it was not trained on, such as Hindi and Russian.',
    tested: 'It got 4.0% of the words wrong in 24 clips from audiobooks (LibriSpeech). Whisper Base got 11.1% wrong, and Whisper Tiny, which we used before, at least 27%.',
  },
  {
    id: 'whisper-base', name: 'Whisper Base', maker: 'OpenAI', released: 'September 2022', size: '77 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/openai/whisper-base', choice: 'Small', tool: 'speech-to-text',
    explanation: 'It turns sound into a picture of pitch over time, then writes the words it recognises one piece at a time.',
    goodAt: 'Clear speech in many languages, on any device.',
    weakAt: 'Names, strong accents and background noise. It can invent words during silence.',
    tested: 'It got 11.1% of the words wrong in 24 clips from audiobooks (LibriSpeech).',
  },
  {
    id: 'birefnet-v2-lite', name: 'BiRefNet V2 Lite', maker: 'Peng Zheng and others', released: 'December 2026', size: '72 MB', license: 'MIT',
    source: 'https://huggingface.co/ZhengPeng7/BiRefNet-V2_lite-DIS5K', choice: 'Best', tool: 'remove-background',
    explanation: 'It looks at the whole picture to find the subject, then at the details again to follow its edge.',
    goodAt: 'People, animals, products and even paintings.',
    weakAt: 'Pictures without one clear subject, and see-through things such as glass.',
    tested: 'It cut out a portrait photo, a cat, a coffee cup and a Van Gogh cleanly. It lost part of the dark dress of the Mona Lisa.',
  },
  {
    id: 'modnet', name: 'MODNet', maker: 'Zhanghan Ke and others', released: 'November 2020', size: '7 MB', license: 'Apache 2.0',
    source: 'https://github.com/ZHKKKe/MODNet', choice: 'Small', tool: 'remove-background',
    explanation: 'It decides for every pixel how much belongs to the person, so soft edges such as hair can be partly see-through.',
    goodAt: 'Photos of one or more people.',
    weakAt: 'Products, pets and objects.',
    tested: 'A black and white photo of Abraham Lincoln came out clean. A Van Gogh self-portrait lost most of its face, and a cat vanished almost completely.',
  },
  {
    id: 'lfm2-5-vl', name: 'LFM2.5-VL 450M', maker: 'Liquid AI', released: 'April 2026', size: '315 MB', license: 'LFM Open License',
    source: 'https://huggingface.co/LiquidAI/LFM2.5-VL-450M', choice: 'Best', tool: 'image-labels',
    explanation: 'A small language model that can also see. It turns the picture into something like words, then writes about it.',
    goodAt: 'Short descriptions of everyday scenes.',
    weakAt: 'Reading text, naming artworks and people, and counting.',
    tested: 'It described a cat and a coffee cup well, down to the spoon on the saucer. It also called a Van Gogh self-portrait The Starry Night.',
  },
  {
    id: 'lfm2-5-1-2b', name: 'LFM2.5 1.2B Instruct', maker: 'Liquid AI', released: 'January 2026', size: '760 MB', license: 'LFM Open License',
    source: 'https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct', choice: 'Best', tool: 'lighthouse',
    explanation: 'A language model that writes one word at a time, like the ones behind chatbots, but small enough for a browser.',
    goodAt: 'Short, lively answers in character.',
    weakAt: 'Keeping facts straight. In our game the plot is fixed, and the model only makes small talk.',
    tested: 'It stayed in character in 11 of 12 odd questions. The smaller 350M version wrote computer code and praised pizza when asked, and changed the story, so we did not use it.',
  },
  {
    id: 'mobilenetv4-small', name: 'MobileNetV4 Small', maker: 'Google (design), Ross Wightman (training)', released: 'June 2024', size: '8 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/timm/mobilenetv4_conv_small.e2400_r224_in1k', choice: 'Small', tool: 'image-labels',
    explanation: 'It compares a picture with the 1,000 categories it was trained on and gives each one a score. It was designed to be fast on phones.',
    goodAt: 'Animals, food, vehicles and everyday objects.',
    weakAt: 'Anything outside its 1,000 categories, and pictures with many things in them.',
    tested: 'It named a tabby cat and a tiger correctly. The smaller 8-bit version loaded without errors but called the tiger a knee pad, so we use the 16-bit version.',
  },
  {
    id: 'embeddinggemma-2', name: 'EmbeddingGemma 2', maker: 'Google', released: 'October 2026', size: '207 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/google/embeddinggemma-2', choice: 'Best', tool: 'search-by-meaning',
    explanation: 'It turns each passage into a list of numbers, so that passages with similar meanings end up close together.',
    goodAt: 'More than 100 languages, also when the question and the text are in different ones.',
    weakAt: 'Exact names and numbers. Ctrl+F is better for those.',
    tested: 'It put the right passage first for 81% of 134 questions about Wikipedia texts. MiniLM managed 78%, so for English the small model is nearly as good.',
  },
  {
    id: 'minilm', name: 'all-MiniLM-L6-v2', maker: 'Sentence Transformers', released: 'August 2021', size: '23 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2', choice: 'Small', tool: 'search-by-meaning',
    explanation: 'It turns each passage into a list of 384 numbers. Passages with similar meanings get similar numbers, so the closest ones can be found.',
    goodAt: 'Matching short English passages that use different words for the same thing.',
    weakAt: 'Other languages, and passages longer than about 200 words, where it ignores the end.',
    tested: 'We asked a rental agreement "Can I leave before the year is over?" The clause about ending the agreement early came first, though it shares almost no words with the question.',
  },
];

export const modelsFor = (tool: string): readonly Model[] => MODELS.filter((model) => model.tool === tool);
