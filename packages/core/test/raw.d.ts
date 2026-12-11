// Vite `?raw` imports (used by tests to read source text without Node types in core).
declare module '*?raw' {
  const content: string;
  export default content;
}
