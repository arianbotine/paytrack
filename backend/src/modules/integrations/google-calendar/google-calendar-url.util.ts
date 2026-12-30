/**
 * Remove barras finais (`/`) de uma URL em tempo linear, evitando backtracking de regex.
 */
export function stripTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') {
    end -= 1;
  }
  return url.slice(0, end);
}
