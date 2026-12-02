import { useToastLift } from '@robes/ui-native';
import { useRef, useState } from 'react';
import { Dimensions, type HostInstance } from 'react-native';

// Lifts toasts above a foot held at the screen's foot by its distance from the window's bottom
// edge, measured in the window, since the screen holding it may not reach the window's foot (a
// tab's stack screen stands above the tab bar's inset): a lift by the foot's own height fell short
// and the Undo covered Update look (TestFlight, 18 Nov).
export function useToastLiftOverFoot(on: boolean) {
  const ref = useRef<HostInstance>(null);
  const [lift, setLift] = useState(0);
  useToastLift(on ? lift : 0);
  const measure = () => {
    ref.current?.measureInWindow((_x, y) => {
      const fromFoot = Math.round(Dimensions.get('window').height - y);
      if (fromFoot > 0) setLift(fromFoot);
    });
  };
  return { ref, measure };
}
