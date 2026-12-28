import { speak } from './uci.ts';

const receive = speak((text) => postMessage(text));
onmessage = (event: MessageEvent<string>) => receive(event.data);
