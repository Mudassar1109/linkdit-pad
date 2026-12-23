const LETTERS: Record<string, string> = {
  "ا":"a","آ":"aa","ب":"b","پ":"p","ت":"t","ٹ":"ṭ","ث":"s","ج":"j","چ":"ch","ح":"h","خ":"kh",
  "د":"d","ڈ":"ḍ","ذ":"z","ر":"r","ڑ":"ṛ","ز":"z","ژ":"zh","س":"s","ش":"sh","ص":"s","ض":"z",
  "ط":"t","ظ":"z","ع":"'","غ":"gh","ف":"f","ق":"q","ک":"k","گ":"g","ل":"l","م":"m","ن":"n",
  "ں":"n","و":"o","ؤ":"o","ہ":"h","ھ":"h","ء":"'","ی":"i","ے":"ay","ئ":"e","ۓ":"ain",
  "چ":"ch","ۃ":"h","،":",","۔":".","؟":"?","؛":";","٪":"%","ـ":"",
};
const MARKS: Record<string, string> = {
  "َ":"a","ِ":"i","ُ":"u","ً":"an","ٍ":"in","ٌ":"un","ْ":"","ّ":"",
};

/**
 * Best-effort Urdu-script to Roman Urdu transliteration.
 * This is transliteration, not semantic translation; spelling conventions vary.
 */
export function toRomanUrdu(input: string): string {
  return Array.from(input).map((char) => MARKS[char] ?? LETTERS[char] ?? char).join("")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}
