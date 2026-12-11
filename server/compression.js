import { gzipSync } from 'node:zlib';

export function compressResponses(req, res, next) {
  const send = res.send.bind(res);
  res.send = body => {
    const type = res.get('Content-Type') || '';
    if ((typeof body === 'string' || Buffer.isBuffer(body)) && /json|javascript|text\/|svg/.test(type) && !res.get('Content-Encoding')) {
      res.vary('Accept-Encoding');
      const accepts = (req.get('Accept-Encoding') || '').split(',').some(value => /^\s*gzip(?:\s*;\s*q=(?!0(?:\.0*)?\s*$)[\d.]+)?\s*$/.test(value));
      if (accepts && Buffer.byteLength(body) >= 1024) {
        res.set('Content-Encoding', 'gzip');
        return send(gzipSync(body));
      }
    }
    return send(body);
  };
  next();
}
