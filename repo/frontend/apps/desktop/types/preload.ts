export type ElectronRendererMessagePort = MessagePort & {
  onclose: ((event: Event) => void) | null;
};
