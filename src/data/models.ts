/** What we tell people about the models. The versions the site loads are fixed in src/workers/. */
export interface Model {
  id: string;
  name: string;
  maker: string;
  released: string;
  /** Download size of the model itself, without the shared 14 MB runtime. */
  size: string;
  license: string;
  source: string;
  tool: string;
  explanation: string;
  goodAt: string;
  weakAt: string;
  /** What happened when we ran it on this site. */
  tested: string;
}

export const LAST_TESTED = '27 December 2026';

export const MODELS: readonly Model[] = [
  {
    id: 'indra-tiny', name: 'Indra Tiny', maker: 'Datalab', released: 'December 2026', size: '0.5 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/datalab-to/indra-tiny', tool: 'image-to-text',
    explanation: 'Three very small models work in turn: one finds the lines of text, one checks which way up the page is, and one reads each line.',
    goodAt: 'Clear printed text in the Latin alphabet.',
    weakAt: 'Handwriting, maths, and scripts such as Chinese or Arabic.',
    tested: 'It read every item and price on our sample receipt correctly, but not the exact spacing between columns.',
  },
  {
    id: 'whisper-tiny', name: 'Whisper Tiny', maker: 'OpenAI', released: 'September 2022', size: '41 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/openai/whisper-tiny', tool: 'speech-to-text',
    explanation: 'It turns sound into a picture of pitch over time, then writes the words it recognises one piece at a time. This is the smallest of the Whisper family.',
    goodAt: 'Short, clear speech, especially English.',
    weakAt: 'Names, strong accents and background noise. It can invent words during silence.',
    tested: 'It got every word right in an 11-second clip of a 1961 speech, but left out some punctuation.',
  },
  {
    id: 'whisper-base', name: 'Whisper Base', maker: 'OpenAI', released: 'September 2022', size: '77 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/openai/whisper-base', tool: 'speech-to-text',
    explanation: 'The next size up from Whisper Tiny, with about twice as many parameters. Choose "Accurate" in the tool to use it.',
    goodAt: 'The same jobs as Whisper Tiny, with fewer mistakes in accents and other languages.',
    weakAt: 'Speed. It takes longer than Tiny and can still invent words during silence.',
    tested: 'It gave the same text as Whisper Tiny for our 11-second clip and took about half as long again. The difference should matter more with harder recordings.',
  },
  {
    id: 'modnet', name: 'MODNet', maker: 'Zhanghan Ke and others', released: 'November 2020', size: '7 MB', license: 'Apache 2.0',
    source: 'https://github.com/ZHKKKe/MODNet', tool: 'remove-background',
    explanation: 'It decides for every pixel how much belongs to the person, so soft edges such as hair can be partly see-through.',
    goodAt: 'Photos of one or more people.',
    weakAt: 'Products, pets and objects.',
    tested: 'A black and white photo of Abraham Lincoln came out clean. Paintings did not: a Van Gogh self-portrait lost most of its face.',
  },
  {
    id: 'mobilenetv4-small', name: 'MobileNetV4 Small', maker: 'Google (design), Ross Wightman (training)', released: 'June 2024', size: '8 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/timm/mobilenetv4_conv_small.e2400_r224_in1k', tool: 'image-labels',
    explanation: 'It compares a picture with the 1,000 categories it was trained on and gives each one a score. It was designed to be fast on phones.',
    goodAt: 'Animals, food, vehicles and everyday objects.',
    weakAt: 'Anything outside its 1,000 categories, and pictures with many things in them.',
    tested: 'It named a tabby cat and a tiger correctly. The smaller 8-bit version loaded without errors but called the tiger a knee pad, so we use the 16-bit version.',
  },
  {
    id: 'minilm', name: 'all-MiniLM-L6-v2', maker: 'Sentence Transformers', released: 'August 2021', size: '23 MB', license: 'Apache 2.0',
    source: 'https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2', tool: 'search-by-meaning',
    explanation: 'It turns each passage into a list of 384 numbers. Passages with similar meanings get similar numbers, so the closest ones can be found.',
    goodAt: 'Matching short English passages that use different words for the same thing.',
    weakAt: 'Other languages, and passages longer than about 200 words, where it ignores the end.',
    tested: 'We asked a rental agreement "Can I leave before the year is over?" The clause about ending the agreement early came first, though it shares almost no words with the question.',
  },
];

export const modelsFor = (tool: string): readonly Model[] => MODELS.filter((model) => model.tool === tool);
