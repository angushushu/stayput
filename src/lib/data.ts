import Papa from 'papaparse';

/** Reformats without converting values, so long IDs and "1.0" come out exactly as they went in. */
export function formatJson(text: string, indent: number): string {
  JSON.parse(text); // Throws a SyntaxError that says where the problem is.
  const tokens = text.match(/"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g) ?? [];
  const newline = (depth: number): string => (indent > 0 ? `\n${' '.repeat(indent * depth)}` : '');
  let depth = 0;
  let output = '';
  tokens.forEach((token, i) => {
    if (token === '{' || token === '[') {
      depth += 1;
      const isEmpty = tokens[i + 1] === '}' || tokens[i + 1] === ']';
      output += token + (isEmpty ? '' : newline(depth));
    } else if (token === '}' || token === ']') {
      depth -= 1;
      const isEmpty = tokens[i - 1] === '{' || tokens[i - 1] === '[';
      output += (isEmpty ? '' : newline(depth)) + token;
    } else if (token === ',') output += token + newline(depth);
    else if (token === ':') output += indent > 0 ? ': ' : ':';
    else output += token;
  });
  return output;
}

export function csvToJson(csv: string): string {
  const { data, errors } = Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: 'greedy' });
  // A single column has no delimiter to detect, which is fine.
  const problem = errors.find((error) => error.type !== 'Delimiter');
  if (problem) throw new SyntaxError(`Row ${(problem.row ?? 0) + 2}: ${problem.message}`);
  return JSON.stringify(data, null, 2);
}

const toCell = (value: unknown): unknown =>
  typeof value === 'object' && value !== null ? JSON.stringify(value) : value;

export function jsonToCsv(json: string): string {
  const parsed: unknown = JSON.parse(json);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const isTable = rows.every((row) => typeof row === 'object' && row !== null && !Array.isArray(row));
  if (!isTable) throw new SyntaxError('The JSON has to be a list of objects, such as [{"name": "Ann"}].');
  const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return Papa.unparse({ fields, data: rows.map((row) => fields.map((field) => toCell(row[field]))) }, { newline: '\n' });
}
