import { textSizeScale } from '../../data/production';
import type { TextPlacement } from '../../types/production';

/** What the viewer sees of the on-screen text, as large as the frame allows. */
export const textStyle = ({ x, y, size }: TextPlacement) => ({
  left: `${x}%`,
  top: `${y}%`,
  fontSize: `${textSizeScale[size]}cqw`,
});
export const textClass = (hasBox: boolean): string =>
  `absolute w-max max-w-[88cqw] -translate-x-1/2 -translate-y-1/2 whitespace-pre-wrap break-words text-center font-body font-bold leading-[1.2] text-white ${
    hasBox
      ? 'rounded-[1.5cqw] bg-black/80 px-[2.5cqw] py-[1.2cqw]'
      : '[text-shadow:0_0_0.12em_rgb(0_0_0/0.9),0_0.06em_0.25em_rgb(0_0_0/0.7)]'
  }`;
