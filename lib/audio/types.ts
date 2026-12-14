// Shared shapes for the in-browser audio engine. Everything in lib/audio runs
// on the visitor's machine: a decoded file is Float32 channels plus its rate.
// ToolError carries the code the ui-strings map turns into a sentence.

export type AudioData = {
  channels: Float32Array[];
  sampleRate: number;
  duration: number;
};

/** Engine failures carry a short code; the tool maps each code to its
 * ui-strings sentence so no engine file ever writes visitor-facing words. */
export class ToolError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ToolError";
    this.code = code;
  }
}
