'use strict';
// A payment QR image is stored once under the hash of what was uploaded, and
// referred to by an address, so the same address always shows the same image.
const crypto = require('node:crypto');

const PREFIX = '/api/payment-images/';
const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
const ADDRESS = /^\/api\/payment-images\/([0-9a-f]{64})$/;

/** The image inside a data URL, or null when this is not one. */
function parseUpload(value) {
  const match = DATA_URL.exec(value || '');
  if (!match) return null;
  return {
    id: crypto.createHash('sha256').update(value).digest('hex'),
    mime: match[1],
    data: Buffer.from(match[2], 'base64'),
  };
}

/** The id in an address, or null. */
const imageId = (value) => ADDRESS.exec(value || '')?.[1] || null;
const addressOf = (id) => `${PREFIX}${id}`;

/**
 * Payment methods with every uploaded image replaced by its address, and those
 * images. A method without an image stays as it is.
 */
function separateImages(methods) {
  const images = [];
  const separated = methods.map((method) => {
    const image = parseUpload(method.qrImage);
    if (!image) return method;
    images.push(image);
    return { ...method, qrImage: addressOf(image.id) };
  });
  return { methods: separated, images };
}

module.exports = { imageId, parseUpload, separateImages };
