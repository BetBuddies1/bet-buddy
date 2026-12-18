import { useLayoutEffect, useRef, useState } from 'react';

const width = 384;
const height = 832;

// Keep the game in its own viewport so media queries, dvh and pointer coordinates
// all see the same full screen. Only the developer controls live in the host.
export const toolbarHost = window.frameElement?.ownerDocument.getElementById('preview-tools');
export const devWindow = toolbarHost?.ownerDocument.defaultView ?? window;

export function toggleDevice() {
  const url = new URL(devWindow.location.href);
  if (toolbarHost) url.searchParams.delete('device');
  else url.searchParams.set('device', 's25plus');
  devWindow.location.assign(url);
}

export function DevicePreview() {
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [size, setSize] = useState('');
  const [source] = useState(() => {
    const url = new URL(location.href);
    url.searchParams.set('device', 'screen');
    return url.href;
  });

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      setScale(Math.min(1, contentRect.width / width, contentRect.height / height));
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  return <div className="dev-preview">
    <div id="preview-tools" />
    <div className="dev-size">
      <strong>Galaxy S25+</strong> {size} · {Math.round(scale * 100)} %
    </div>
    <div ref={stage} className="dev-stage">
      <iframe title="Galaxy S25+" src={source} width={width} height={height}
        style={{ transform: 'scale(' + scale + ')' }}
        onLoad={event => {
          const screen = event.currentTarget.contentWindow;
          if (screen) setSize(screen.innerWidth + ' × ' + screen.innerHeight + ' CSS-px');
        }} />
    </div>
  </div>;
}
