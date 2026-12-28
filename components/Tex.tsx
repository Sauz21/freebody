import katex from "katex";

/** Only ever given strings built by the solvers, never text from the problem or the model. */
export function Tex({ children }: { children: string }) {
  return <div className="eq" dangerouslySetInnerHTML={{ __html: katex.renderToString(children, { displayMode: false, throwOnError: false, strict: false }) }} />;
}
