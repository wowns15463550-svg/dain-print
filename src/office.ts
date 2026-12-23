// PDF가 아닌 파일을 넣었을 때, 그 프로그램에서 PDF로 저장하는 길을 알려 줌
const HOW: [RegExp, string, string][] = [
  [/\.(hwpx?|hwt)$/i, "한글", "파일 → PDF로 저장하기"],
  [/\.(pptx?|ppsx?|show)$/i, "파워포인트", "파일 → 내보내기 → PDF/XPS 문서 만들기"],
  [/\.(docx?|rtf|odt)$/i, "워드", "파일 → 다른 이름으로 저장 → 파일 형식을 PDF로"],
  [/\.(xlsx?|cell|csv)$/i, "엑셀", "파일 → 다른 이름으로 저장 → 파일 형식을 PDF로"],
  [/\.psd$/i, "포토샵", "파일 → 다른 이름으로 저장 → 형식을 Photoshop PDF로"],
  [/\.(indd|idml)$/i, "인디자인", "파일 → 내보내기 → Adobe PDF(인쇄)"],
];
export const OFFICE_MAIN: [string, string][] = [["한글", HOW[0][2]], ["파워포인트", HOW[1][2]], ["워드", HOW[2][2]]];
export function officeHelp(name: string): { app: string; how: string } | null {
  const h = HOW.find(([re]) => re.test(name));
  return h ? { app: h[1], how: h[2] } : null;
}
export const officeMsg = (name: string) => {
  const h = officeHelp(name);
  return h ? `${h.app} 파일은 바로 열 수 없어요. ${h.app}에서 '${h.how}'로 저장한 PDF를 넣어 주세요.` : "";
};
