/**
 * Cat Jigsaw — free-form jigsaw on the game canvas. Pick a picture (shared with
 * the room), then assemble it on `JigsawBoard`.
 */

import { useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useArcadeStrings } from '../../locale';
import { PhotoPicker, type PictureDef } from '../photoPicker';
import { useGameNightChannel, useSeat } from '../room';
import { JigsawBoard } from './JigsawBoard';

export function JigsawGame() {
  const t = useArcadeStrings();
  const [picture, setPicture] = useState<PictureDef | null>(null);
  const seat = useSeat();
  const pictureRef = useRef(picture);
  pictureRef.current = picture;
  const sendPic = useGameNightChannel<{ k: 'pic'; picture: PictureDef | null }>('jig-pic', (msg) =>
    setPicture(msg.picture),
  );
  const wasConnectedRef = useRef(false);
  useEffect(() => {
    if (seat.connected && !wasConnectedRef.current && seat.isHost && pictureRef.current) {
      sendPic({ k: 'pic', picture: pictureRef.current });
    }
    wasConnectedRef.current = seat.connected;
  }, [seat.connected, seat.isHost, sendPic]);

  const pick = (p: PictureDef | null) => {
    setPicture(p);
    if (seat.connected) sendPic({ k: 'pic', picture: p });
  };

  if (!picture) {
    return <PhotoPicker prompt={t.puzzle.jigsawPrompt} onPick={pick} />;
  }
  return (
    <ReactFlowProvider>
      <JigsawBoard key={picture.id} picture={picture} onChangePicture={() => pick(null)} />
    </ReactFlowProvider>
  );
}
