export async function createPdf(pages) {
  if (!pages.length) throw new Error('Aucune page à exporter');
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let byteOffset = 0;

  const push = value => {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(bytes);
    byteOffset += bytes.length;
  };
  const beginObject = number => {
    offsets[number] = byteOffset;
    push(`${number} 0 obj\n`);
  };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const pageObjects = pages.map((_, index) => 3 + index * 3);
  beginObject(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  beginObject(2);
  push(`<< /Type /Pages /Count ${pages.length} /Kids [${pageObjects.map(number => `${number} 0 R`).join(' ')}] >>\nendobj\n`);

  for (let index = 0; index < pages.length; index++) {
    const page = pages[index];
    const pageObject = 3 + index * 3;
    const imageObject = pageObject + 1;
    const contentObject = pageObject + 2;
    const landscape = page.width > page.height;
    const pageWidth = landscape ? 841.89 : 595.28;
    const pageHeight = landscape ? 595.28 : 841.89;
    const margin = 18;
    const scale = Math.min((pageWidth - margin * 2) / page.width, (pageHeight - margin * 2) / page.height);
    const imageWidth = page.width * scale;
    const imageHeight = page.height * scale;
    const x = (pageWidth - imageWidth) / 2;
    const y = (pageHeight - imageHeight) / 2;
    const jpeg = new Uint8Array(await page.blob.arrayBuffer());
    const content = `q\n${imageWidth.toFixed(2)} 0 0 ${imageHeight.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im${index + 1} Do\nQ\n`;
    const contentBytes = encoder.encode(content);

    beginObject(pageObject);
    push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /XObject << /Im${index + 1} ${imageObject} 0 R >> >> /Contents ${contentObject} 0 R >>\nendobj\n`);
    beginObject(imageObject);
    push(`<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    push(jpeg);
    push('\nendstream\nendobj\n');
    beginObject(contentObject);
    push(`<< /Length ${contentBytes.length} >>\nstream\n`);
    push(contentBytes);
    push('endstream\nendobj\n');
  }

  const xrefOffset = byteOffset;
  const objectCount = 3 + pages.length * 3;
  push(`xref\n0 ${objectCount}\n0000000000 65535 f \n`);
  for (let number = 1; number < objectCount; number++) {
    push(`${String(offsets[number]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${objectCount} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
