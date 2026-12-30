/** Remove only a stock title that duplicates the version already in the card. */
export function releaseBody(body: string, version: string) {
  const heading = /^#{1,3}\s+(?:what['’]s new in|что нового в)\s+v?([\d.]+)\s*$/i;
  const [first, ...rest] = body.split(/\r?\n/);
  return first.match(heading)?.[1] === version && rest.join("").trim()
    ? rest.join("\n").trimStart() : body;
}
