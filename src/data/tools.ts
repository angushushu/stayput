export const GROUPS = ['AI', 'Images', 'PDF', 'Video and sound', 'Text and data', 'Everyday'] as const;
/** Filters on the home page. A tool can have several, so this cuts across the groups. */
export const TAGS = ['AI', 'Images', 'PDF', 'Video', 'Text', 'Privacy', 'Signing', 'Everyday', 'Fun'] as const;
export type Tag = (typeof TAGS)[number];

export interface Tool {
  slug: string;
  group: (typeof GROUPS)[number];
  tags: readonly Tag[];
  /** Heading of the tool page and name on the panel. */
  name: string;
  /** One line on the panel and under the heading. */
  summary: string;
  /** Page title and description shown by search engines. */
  title: string;
  description: string;
  /** Other words people search for, separated by commas. */
  keywords: string;
  /** Icon name from lucide-static. */
  icon: string;
  help: readonly { question: string; answer: string }[];
}

export const TOOLS: readonly Tool[] = [
  {
    slug: 'image-to-text', group: 'AI', tags: ['AI', 'Images', 'Text'], icon: 'scan-text',
    name: 'Image to text',
    summary: 'Copy the words out of a screenshot, scan or photo.',
    title: 'Image to text: free private OCR in your browser',
    description: 'Extract text from screenshots, scans and photos of documents. The OCR model runs on your device, so the image is never uploaded.',
    keywords: 'ocr, extract text from picture, photo to text, screenshot, scan, read, copy text from image, jpg to text, receipt',
    help: [
      { question: 'What does it read well?', answer: 'Printed text and neat handwriting in English, Chinese, Japanese and about 50 languages in all. It turns pages that are sideways and straightens tilted photos.' },
      { question: 'What does it not read?', answer: 'Maths, messy handwriting, and scripts such as Arabic or Cyrillic. Text on curved or folded paper also gives poor results.' },
    ],
  },
  {
    slug: 'speech-to-text', group: 'AI', tags: ['AI', 'Video', 'Text'], icon: 'mic',
    name: 'Speech to text',
    summary: 'Turn a recording, or your voice, into text or subtitles.',
    title: 'Speech to text: transcribe audio in your browser',
    description: 'Transcribe audio and video files or record your voice, then copy the text or save SRT subtitles. The recording stays on your device.',
    keywords: 'transcribe, transcription, voice, dictation, audio to text, mp3 to text, video to text, whisper, subtitles, srt, captions, record, meeting notes',
    help: [
      { question: 'Best or small?', answer: 'In our test the best model got 4 words in 100 wrong and the small one 11. The best model is a larger download and needs a graphics chip your browser can use. The small one knows more languages.' },
      { question: 'How long does it take?', answer: 'It depends on your device. Try a short clip first. Long recordings can take many minutes on a phone, and the page has to stay open.' },
      { question: 'Can I trust the text?', answer: 'Check names, numbers and quotes. Speech models sometimes write words that were not said, most often during silence or music.' },
    ],
  },
  {
    slug: 'remove-background', group: 'AI', tags: ['AI', 'Images'], icon: 'scissors',
    name: 'Remove the background from a photo',
    summary: 'Cut out a person, pet or product and save a transparent PNG.',
    title: 'Remove the background from a photo, no upload',
    description: 'Cut out people, pets or products and download a transparent PNG at full size. The model runs in your browser and your photo is never uploaded.',
    keywords: 'cut out, cutout, transparent png, background remover, profile picture, headshot, id photo, erase, bg',
    help: [
      { question: 'Which photos work?', answer: 'With the best model, almost any photo with a clear subject: people, pets, products, even paintings. The small model was trained on people and fails on most other things.' },
      { question: 'Is the picture made smaller?', answer: 'Only above about 16 megapixels, which is the limit in some phone browsers.' },
    ],
  },
  {
    slug: 'image-labels', group: 'AI', tags: ['AI', 'Images'], icon: 'tags',
    name: 'Describe an image',
    summary: 'Get a short description, or a list of labels, for a picture.',
    title: 'Describe an image with AI in your browser',
    description: 'Get a written description of a picture for alt text, captions or notes, or a list of labels. Runs on your device with no upload.',
    keywords: 'alt text, caption, label, tags, describe picture, classify, classification, recognize, identify object, what is this, tag photos, image recognition, animal, dog breed',
    help: [
      { question: 'Best or small?', answer: 'The best model writes a few sentences. The small one picks from about 1,000 labels for animals, food, vehicles and everyday objects.' },
      { question: 'Should I rely on it?', answer: 'No. Both models sound sure even when they are wrong, most of all about names, text and artworks. Never use it to decide whether a plant, mushroom or animal is safe.' },
    ],
  },
  {
    slug: 'search-by-meaning', group: 'AI', tags: ['AI', 'Text'], icon: 'text-search',
    name: 'Search a text by meaning',
    summary: 'Find the right passage even if it uses different words.',
    title: 'Search a text by meaning, not exact words',
    description: 'Paste a long document and ask a question in plain English. Finds the closest passages with an AI model that runs in your browser.',
    keywords: 'semantic search, find in document, find passage, ask a document, similar, embeddings, contract, notes',
    help: [
      { question: 'How is this different from Ctrl+F?', answer: 'Ctrl+F needs the exact word. Here, "can I cancel" can find a paragraph about ending the agreement early.' },
      { question: 'Does it write answers?', answer: 'No. It shows passages from your own text, so nothing is made up. The best model also works across languages, such as an English question about a Spanish text.' },
    ],
  },
  {
    slug: 'lighthouse', group: 'AI', tags: ['AI', 'Fun'], icon: 'lighthouse',
    name: 'The Lighthouse: a ghost story game',
    summary: 'Light the lamp before midnight. Talk to the keeper who died there.',
    title: 'The Lighthouse: a free text adventure with an AI ghost',
    description: 'A ten-minute ghost story you play in your browser. Search the island, talk to a dead lighthouse keeper and light the lamp before midnight.',
    keywords: 'game, text adventure, interactive fiction, story, ghost, horror, haunted, role play, ai chat, npc, puzzle, play, fun',
    help: [
      { question: 'Do I need the AI?', answer: 'No. The whole story works without it. With the AI, the keeper also answers things the story did not plan for. It needs a computer with a recent graphics chip.' },
      { question: 'Can the AI change the story?', answer: 'No. The clues, the puzzles and the endings are written by hand. The AI only makes small talk, and it can say strange things.' },
      { question: 'I am stuck. What now?', answer: 'Talk to the keeper more than once, and ask about him before you ask for anything. Then look again at the things in his cottage.' },
    ],
  },
  {
    slug: 'compress-image', group: 'Images', tags: ['Images'], icon: 'image-down',
    name: 'Compress an image',
    summary: 'Get a photo under 100 KB, 200 KB or any size limit.',
    title: 'Compress an image to 100 KB, 200 KB or any size',
    description: 'Set a size limit and get the best-looking JPEG or WebP that fits. Runs in your browser, so your photos are never uploaded.',
    keywords: 'reduce file size, make photo smaller, shrink, kb, jpeg compressor, optimize, 100kb, 200kb, passport photo',
    help: [
      { question: 'How is the size reached?', answer: 'The tool keeps the highest quality that fits. If the picture would turn blocky, it makes the dimensions smaller instead.' },
      { question: 'Will the result pass a 100 KB limit?', answer: 'Yes. Some sites count a kilobyte as 1,000 bytes and others as 1,024. This tool uses the smaller number, so it passes both.' },
    ],
  },
  {
    slug: 'convert-image', group: 'Images', tags: ['Images'], icon: 'images',
    name: 'Convert or resize an image',
    summary: 'Change between JPG, PNG and WebP, and set a new width.',
    title: 'Convert images: PNG to JPG, WebP to PNG and more',
    description: 'Convert PNG, JPG, WebP, AVIF, GIF, BMP and SVG pictures and resize them in bulk. Everything happens in your browser.',
    keywords: 'png to jpg, jpg to png, webp to jpg, webp to png, avif to jpg, svg to png, change format, converter, resize, dimensions, width, pixels, heic to jpg',
    help: [
      { question: 'Which files can I open?', answer: 'Anything your browser can show. iPhone HEIC photos open in Safari but not in most other browsers.' },
      { question: 'Which format should I pick?', answer: 'JPG for photos you send to other people, PNG for screenshots and logos, WebP for web pages.' },
      { question: 'What happens to a transparent background?', answer: 'PNG and WebP keep it. JPG cannot, so it becomes white. Animations are saved as a single still picture.' },
    ],
  },
  {
    slug: 'color-palette', group: 'Images', tags: ['Images'], icon: 'palette',
    name: 'Get colors from an image',
    summary: 'Pull a color palette out of any picture.',
    title: 'Color palette from an image: HEX, RGB and CSS',
    description: 'Find the main colors in a photo or design and copy them as HEX, RGB, CSS variables or JSON. Runs in your browser, no upload.',
    keywords: 'colour, color picker, palette, hex, rgb, dominant colors, scheme, css variables, extract colors, theme',
    help: [
      { question: 'How are the colors chosen?', answer: 'Similar pixels are grouped together, and each color is the average of one group. The percentages show how much of the picture each group covers.' },
      { question: 'Why is a small bright detail missing?', answer: 'Ask for more colors. Small areas only get their own color when there is room for them.' },
    ],
  },
  {
    slug: 'remove-exif', group: 'Images', tags: ['Images', 'Privacy'], icon: 'map-pin-off',
    name: 'Remove location and EXIF data',
    summary: 'See what a photo says about you, then take it out.',
    title: 'Remove EXIF and GPS location from photos',
    description: 'See the location, camera and date stored in a photo, then remove them with no loss of quality and no upload.',
    keywords: 'metadata, gps, geotag, strip, privacy, camera info, photo data viewer, anonymize',
    help: [
      { question: 'What is removed?', answer: 'Location, camera, dates, software, captions, embedded previews and anything added after the end of the image. The picture itself is copied exactly.' },
      { question: 'What stays?', answer: 'Colour profiles and, for a rotated JPEG or WebP, one small tag that says which way is up.' },
      { question: 'Does this make a photo anonymous?', answer: 'No. Faces, street signs and visible watermarks are part of the picture.' },
    ],
  },
  {
    slug: 'sign-pdf', group: 'PDF', tags: ['PDF', 'Signing', 'Privacy'], icon: 'signature',
    name: 'Sign or fill in a PDF',
    summary: 'Draw a signature, type text, tick boxes and highlight.',
    title: 'Sign a PDF online free, with no upload',
    description: 'Draw your signature, fill in forms, tick boxes, highlight and add a stamp to a PDF, then save it. The file never leaves your browser.',
    keywords: 'signature, esign, e-sign, fill form, fill out pdf, annotate, highlight, check box, checkmark, write on pdf, add text, edit pdf, autograph, stamp, initials',
    help: [
      { question: 'Does this signature count?', answer: 'A drawn signature is accepted for many everyday documents, but rules differ by country and document. This is a picture of your signature, not a certificate that proves who signed.' },
      { question: 'Can I change the text already in the PDF?', answer: 'No. You can add things on top, but not edit what is there. Do not cover private details this way, because the words underneath stay in the file.' },
      { question: 'What if the PDF already has a digital signature?', answer: 'Saving a changed copy breaks the check on the earlier signature. Ask the other person how they want you to sign.' },
    ],
  },
  {
    slug: 'merge-pdf', group: 'PDF', tags: ['PDF'], icon: 'combine',
    name: 'Merge PDF files',
    summary: 'Join several PDFs into one, in the order you choose.',
    title: 'Merge PDF files without uploading them',
    description: 'Combine PDF files into one document in any order. Works in your browser with no upload, watermark or sign-up.',
    keywords: 'combine pdf, join pdf, put pdfs together, append, pdf merger',
    help: [
      { question: 'Do links and forms survive?', answer: 'Page content and most links do. Bookmarks are lost, and form fields may stop working.' },
      { question: 'Can I merge a file with a password?', answer: 'No. Remove the password in the program that set it, then try again.' },
    ],
  },
  {
    slug: 'split-pdf', group: 'PDF', tags: ['PDF'], icon: 'split',
    name: 'Split a PDF',
    summary: 'Pull out the pages you need, in any order.',
    title: 'Split a PDF or extract pages, no upload',
    description: 'Take single pages or ranges out of a PDF, or put its pages in a new order. The file stays on your device.',
    keywords: 'extract pages, delete pages, remove pages, separate pdf, reorder pages, pdf splitter, cut pdf',
    help: [
      { question: 'How do I write the pages?', answer: 'Use commas and dashes: 1-3, 7 takes four pages, and 5- means page 5 to the end. Pages come out in the order you write them.' },
      { question: 'Can I delete a page?', answer: 'Yes. List the pages you want to keep. To drop page 4 of 10, write 1-3, 5-10.' },
    ],
  },
  {
    slug: 'images-to-pdf', group: 'PDF', tags: ['PDF', 'Images'], icon: 'file-image',
    name: 'Images to PDF',
    summary: 'Put photos or scans into one PDF, one per page.',
    title: 'Images to PDF: turn JPG and PNG into one file',
    description: 'Combine JPG, PNG and WebP pictures into a single PDF, one per page. Runs in your browser with no upload.',
    keywords: 'jpg to pdf, png to pdf, photo to pdf, picture to pdf, scan to pdf, convert image to pdf',
    help: [
      { question: 'What size are the pages?', answer: 'A4 or US Letter with a small margin, turned to suit each picture, or a page that fits each picture exactly.' },
      { question: 'Does the quality change?', answer: 'Upright JPG and PNG files go in unchanged. Rotated photos and other formats are saved again as high-quality JPG.' },
    ],
  },
  {
    slug: 'make-stamp', group: 'PDF', tags: ['Signing', 'Images', 'Fun'], icon: 'stamp',
    name: 'Make a stamp',
    summary: 'Design a round, square or oblong stamp with a clear background.',
    title: 'Stamp maker: transparent PNG stamps and seals',
    description: 'Design a round, square or rectangular stamp with your own text and save it as a transparent PNG to place on documents.',
    keywords: 'seal, rubber stamp, signature stamp, logo, approved, paid, transparent png, company stamp, chop, name seal',
    help: [
      { question: 'How do I put it on a PDF?', answer: 'Save the PNG, open Sign or fill in a PDF, and choose Picture or stamp.' },
      { question: 'Is a stamp legally valid?', answer: 'That depends on your country and the document. Only make stamps for yourself or an organization you act for. Copying an official or government seal is a crime in many places.' },
    ],
  },
  {
    slug: 'edit-video', group: 'Video and sound', tags: ['Video'], icon: 'film',
    name: 'Compress or trim a video',
    summary: 'Hit a size limit, cut a clip or save a frame.',
    title: 'Compress a video to 8 MB, 10 MB or 25 MB, or trim it',
    description: 'Make a video small enough for email or chat, cut out a clip, lower the resolution or save a frame. Runs in your browser with no upload.',
    keywords: 'video compressor, reduce video size, mp4, mov, webm, mkv, discord 10mb, email, whatsapp, trim, cut, clip, resize video, 720p, screenshot from video, extract frame, mute, remove sound, convert to mp4',
    help: [
      { question: 'How long does it take?', answer: 'Often less time than the video lasts, but it depends on your device. Keep the page open. For long or very large videos, a desktop program is a better choice.' },
      { question: 'Why did the picture get smaller?', answer: 'When a size limit leaves too little data for the full picture, a smaller sharp picture looks better than a large blocky one.' },
      { question: 'Which files can I open?', answer: 'Most MP4, MOV, WebM and MKV files. It depends on what your browser can play. The result is always MP4.' },
    ],
  },
  {
    slug: 'edit-subtitles', group: 'Video and sound', tags: ['Video', 'Text'], icon: 'captions',
    name: 'Fix subtitle timing',
    summary: 'Shift, stretch, split or join SRT and VTT subtitles.',
    title: 'Fix subtitle timing: shift, sync and convert SRT and VTT',
    description: 'Move subtitles earlier or later, fix drift, split long lines, join short ones and convert between SRT and VTT in your browser.',
    keywords: 'srt, vtt, sync subtitles, delay, shift, subtitle editor, captions, convert srt to vtt, resync, frame rate',
    help: [
      { question: 'The subtitles start in sync but drift later. What helps?', answer: 'Use Speed. Drift usually means the subtitles were made for a different frame rate, such as 25 instead of 23.976.' },
      { question: 'I have no subtitles yet.', answer: 'Use Speech to text to make them from your recording, then fix the timing here.' },
    ],
  },
  {
    slug: 'sort-lines', group: 'Text and data', tags: ['Text'], icon: 'arrow-down-a-z',
    name: 'Sort lines of text',
    summary: 'Alphabetise a list and remove duplicates.',
    title: 'Sort lines alphabetically and remove duplicates',
    description: 'Sort a list from A to Z, by length or at random, and remove duplicate or blank lines. Works as you type.',
    keywords: 'alphabetical order, alphabetize, order list, dedupe, remove duplicate lines, unique, shuffle, randomize, reverse, text sorter',
    help: [
      { question: 'How are numbers sorted?', answer: 'By value, so "item 2" comes before "item 10".' },
      { question: 'Can I remove duplicates without sorting?', answer: 'Yes. Choose "Keep order" and tick "Remove duplicates". The first copy of each line stays.' },
    ],
  },
  {
    slug: 'word-counter', group: 'Text and data', tags: ['Text'], icon: 'letter-text',
    name: 'Word counter',
    summary: 'Count words, characters, sentences and reading time.',
    title: 'Word counter: words, characters and reading time',
    description: 'Count words, characters, sentences and paragraphs as you type, with an estimated reading time. Your text stays on your device.',
    keywords: 'word count, character count, letter count, essay length, characters without spaces, reading time, tweet length',
    help: [
      { question: 'How is reading time worked out?', answer: 'At 230 words a minute, a common pace for reading silently.' },
      { question: 'Why does another program show a different number?', answer: 'Programs treat hyphens, web addresses and symbols differently. A gap of one or two per cent is normal.' },
    ],
  },
  {
    slug: 'change-case', group: 'Text and data', tags: ['Text'], icon: 'case-sensitive',
    name: 'Change text case',
    summary: 'Switch to UPPER, lower, Title, camelCase and more.',
    title: 'Change text case: upper, lower, title and camelCase',
    description: 'Convert text to upper case, lower case, title case, sentence case, camelCase, snake_case or kebab-case.',
    keywords: 'uppercase, lowercase, capital letters, caps lock, capitalize, title case, sentence case, camelcase, snake case, kebab case',
    help: [
      { question: 'How does title case work?', answer: 'It capitalises every word. Style guides keep words such as "of" and "the" small, so check those yourself.' },
      { question: 'Will names survive sentence case?', answer: 'No. Everything except the start of each sentence becomes lower case, including names.' },
    ],
  },
  {
    slug: 'json-formatter', group: 'Text and data', tags: ['Text'], icon: 'braces',
    name: 'JSON formatter',
    summary: 'Tidy, check or minify JSON.',
    title: 'JSON formatter and validator that keeps data private',
    description: 'Format, validate or minify JSON in your browser. Nothing you paste is sent anywhere, and long numbers are kept exactly.',
    keywords: 'beautify json, pretty print, validate json, json lint, minify json, json viewer',
    help: [
      { question: 'Does it change my data?', answer: 'No. Only the spacing changes. Long IDs keep every digit, which many formatters get wrong.' },
      { question: 'Why is my JSON not valid?', answer: 'The usual causes are a comma after the last item, single quotes, or names without quotes.' },
    ],
  },
  {
    slug: 'csv-to-json', group: 'Text and data', tags: ['Text'], icon: 'table',
    name: 'CSV to JSON',
    summary: 'Convert a table to JSON, or JSON back to CSV.',
    title: 'CSV to JSON and JSON to CSV converter',
    description: 'Convert CSV or cells copied from a spreadsheet to JSON, and JSON to CSV. Runs in your browser with no upload.',
    keywords: 'json to csv, convert csv, excel to json, spreadsheet, tsv, table converter',
    help: [
      { question: 'Can I paste from Excel or Google Sheets?', answer: 'Yes. Copy the cells with their header row and paste them. Commas, tabs and semicolons are detected.' },
      { question: 'Are numbers converted?', answer: 'No. Every CSV value becomes text, so postcodes and phone numbers keep their leading zeros.' },
    ],
  },
  {
    slug: 'compare-text', group: 'Text and data', tags: ['Text'], icon: 'git-compare',
    name: 'Compare two texts',
    summary: 'See what changed between two versions, side by side.',
    title: 'Compare two texts and see the differences',
    description: 'Paste two versions of a contract, essay, list or code and see every added, removed and changed word side by side. No upload.',
    keywords: 'diff, difference, text compare, code diff, changes, versions, contract, side by side, check changes, redline',
    help: [
      { question: 'Can I compare Word or PDF files?', answer: 'Copy the text out of both files and paste it here. Layout and pictures are not compared.' },
      { question: 'Why is a moved paragraph shown twice?', answer: 'A move counts as taking the paragraph out in one place and adding it in another.' },
    ],
  },
  {
    slug: 'hide-private-data', group: 'Text and data', tags: ['Text', 'Privacy', 'AI'], icon: 'shield-check',
    name: 'Hide private data before using AI',
    summary: 'Swap keys, emails and names for labels, then swap them back.',
    title: 'Hide private data before you paste it into ChatGPT',
    description: 'Replace API keys, emails, phone numbers and names with labels before you paste text into an AI chat, then restore them in the answer.',
    keywords: 'redact, anonymize, mask, api key, secrets, pii, chatgpt, claude, privacy, remove personal information, sanitize logs, restore',
    help: [
      { question: 'How do I get the real values back?', answer: 'Keep this page open and paste the AI answer into the second box. The labels turn back into the originals. Closing the page forgets them.' },
      { question: 'Does it find everything?', answer: 'No. It looks for common patterns, so names, addresses and unusual keys can slip through. Add your own words to the list and read the result before you share it.' },
    ],
  },
  {
    slug: 'qr-code', group: 'Everyday', tags: ['Everyday'], icon: 'qr-code',
    name: 'QR code generator',
    summary: 'Make a QR code for a link, text or Wi-Fi.',
    title: 'QR code generator: free, no sign-up, never expires',
    description: 'Make a QR code for a link, some text or your Wi-Fi network, and save it as PNG or SVG. Codes never expire.',
    keywords: 'qr, barcode, wifi qr, link to qr, url, share wifi, qr maker',
    help: [
      { question: 'Will the code stop working?', answer: 'No. Your link is written into the code itself. It works for as long as the page it points to does.' },
      { question: 'PNG or SVG?', answer: 'PNG for screens and documents. SVG for printing, because it stays sharp at any size.' },
    ],
  },
  {
    slug: 'equation-solver', group: 'Everyday', tags: ['Everyday'], icon: 'square-function',
    name: 'Equation solver',
    summary: 'Solve equations such as x² − 5x + 6 = 0.',
    title: 'Equation solver: linear, quadratic and higher',
    description: 'Solve linear, quadratic, cubic and higher polynomial equations, with real and complex answers. Also works as a calculator.',
    keywords: 'solve for x, quadratic formula, algebra, math, maths, calculator, cubic, polynomial, roots',
    help: [
      { question: 'What can I type?', answer: 'One unknown letter, with + - * / ^ and brackets. 2x means 2 times x. Without an unknown it works as a calculator.' },
      { question: 'What is not supported?', answer: 'Dividing by the unknown, roots, sin, log, and several equations at once.' },
      { question: 'Are the answers exact?', answer: 'They are decimals rounded to 10 digits.' },
    ],
  },
  {
    slug: 'unit-converter', group: 'Everyday', tags: ['Everyday'], icon: 'ruler',
    name: 'Unit converter',
    summary: 'Convert length, weight, temperature, volume and more.',
    title: 'Unit converter: length, weight, temperature, volume',
    description: 'Convert between metric, US and UK units of length, weight, temperature, volume, area, speed and data size.',
    keywords: 'km to miles, cm to inches, kg to lbs, pounds, feet, celsius to fahrenheit, cups to ml, gallons, litres, metric, imperial, mph',
    help: [
      { question: 'Why are there two gallons?', answer: 'A UK gallon is about 20% larger than a US gallon. The spoon, cup and pint sizes here are the US ones.' },
      { question: 'What is the difference between MB and MiB?', answer: 'A megabyte (MB) is 1,000,000 bytes. A mebibyte (MiB) is 1,048,576. Windows shows MiB but labels it MB.' },
    ],
  },
  {
    slug: 'date-calculator', group: 'Everyday', tags: ['Everyday'], icon: 'calendar-days',
    name: 'Date calculator',
    summary: 'Count days or workdays, or find a date from today.',
    title: 'Date calculator: days between dates and workdays',
    description: 'Count the days, weeks and workdays between two dates, or find the date 100 days, 6 months or 10 workdays from any day.',
    keywords: 'days between, days from today, business days, working days, deadline, countdown, age, add days, 100 days from now, weeks',
    help: [
      { question: 'Is the first day counted?', answer: 'No. From Monday to Tuesday is one day. Add one if both days should count.' },
      { question: 'Are public holidays left out?', answer: 'No. Workdays are Monday to Friday. Take away the holidays in your country yourself.' },
    ],
  },
  {
    slug: 'handwriting-font', group: 'Everyday', tags: ['Fun', 'Text'], icon: 'pen-line',
    name: 'Turn your handwriting into a font',
    summary: 'Draw each letter and install the font on your computer.',
    title: 'Handwriting to font: make your own font free',
    description: 'Draw your letters with a pen, finger or mouse and save them as a font file for Word and design apps. No upload.',
    keywords: 'font maker, create font, handwriting font generator, otf, ttf, custom font, calligraphy, own handwriting, typeface, lettering',
    help: [
      { question: 'Do I have to draw every letter?', answer: 'No. Letters you skip use the other case if you drew it, so a font with only capitals works. Anything else falls back to another font.' },
      { question: 'How do I use the font?', answer: 'Open the saved OTF file and choose Install. Restart Word or your design app to see it in the list.' },
      { question: 'Can I finish later?', answer: 'Yes. Your letters stay in this browser on this device until you press Start over or clear your browser data.' },
    ],
  },
  {
    slug: 'send-to-phone', group: 'Everyday', tags: ['Everyday', 'Privacy'], icon: 'smartphone',
    name: 'Send text to your phone',
    summary: 'Move text between a computer and a phone with a QR code.',
    title: 'Send text from computer to phone with a QR code',
    description: 'Type or paste text, scan the code with your phone, and copy it there. No app, no account, and the text never goes through a server.',
    keywords: 'qr, transfer, clipboard, copy to phone, share between devices, pc to phone, phone to pc, airdrop, pair',
    help: [
      { question: 'How do I send from phone to computer?', answer: 'Open this page on the phone and type the text. On the computer, open this page, choose Scan with camera and hold the phone up to it.' },
      { question: 'Is it private?', answer: 'The text is inside the code itself, after the # in a link, a part that browsers do not send to the site. Anyone who can see the code can read it.' },
      { question: 'Can it send files?', answer: 'No. A code holds about 1,200 letters. That is enough for links, addresses and notes.' },
    ],
  },
  {
    slug: 'password-generator', group: 'Everyday', tags: ['Everyday', 'Privacy'], icon: 'key-round',
    name: 'Password generator',
    summary: 'Make a strong random password.',
    title: 'Password generator: strong, random, made locally',
    description: 'Create strong random passwords on your own device with your browser\'s secure random generator. Nothing is sent or saved.',
    keywords: 'random password, strong password, secure, passcode, passphrase',
    help: [
      { question: 'Is it safe to use a website for this?', answer: 'The password is made by your own browser and is not sent or stored. You can turn off your internet connection first if you like.' },
      { question: 'How long should it be?', answer: 'Use 16 characters or more, a different one for each account, and keep them in a password manager.' },
    ],
  },
];

export function toolBySlug(slug: string): Tool {
  const tool = TOOLS.find((candidate) => candidate.slug === slug);
  if (!tool) throw new Error(`Unknown tool: ${slug}`);
  return tool;
}
