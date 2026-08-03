import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// ─── Load .env ───
try {
  const envContent = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf-8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      const key = match[1];
      let value = match[2] || '';
      value = value.replace(/(^['"]|['"]$)/g, '').trim();
      process.env[key] = process.env[key] || value;
    }
  });
} catch(e) {}

// ─── Cloudinary Config ───
const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const API_KEY    = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;

if (!CLOUD_NAME || !API_KEY || !API_SECRET) {
  console.error('❌ Missing env vars');
  process.exit(1);
}

const sheetsDir = path.join(process.cwd(), 'public', 'sheets');
const dataOutputPath = path.join(process.cwd(), 'src', 'data.json');
const data = [];

async function uploadFile(filePath, publicId) {
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${API_SECRET}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const fileBuffer = fs.readFileSync(filePath);
  const blob = new Blob([fileBuffer]);

  const formData = new FormData();
  formData.append('file', blob, path.basename(filePath));
  formData.append('public_id', publicId);
  formData.append('timestamp', String(timestamp));
  formData.append('api_key', API_KEY);
  formData.append('signature', signature);

  const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

  const res = await fetch(url, {
    method: 'POST',
    body: formData
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed: ${res.status} ${text}`);
  }

  const result = await res.json();
  return result.secure_url;
}

async function main() {
  const categories = fs.readdirSync(sheetsDir).filter(f =>
    fs.statSync(path.join(sheetsDir, f)).isDirectory()
  );

  let total = 0;
  for (const cat of categories) {
    const catPath = path.join(sheetsDir, cat);
    const files = fs.readdirSync(catPath).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f));
    total += files.length;
  }

  console.log(`📦 Found ${total} images across ${categories.length} categories`);
  console.log(`☁️  Uploading to Cloudinary (cloud: ${CLOUD_NAME})...\n`);

  let count = 0;
  for (const category of categories) {
    const catPath = path.join(sheetsDir, category);
    const files = fs.readdirSync(catPath).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f));

    for (const file of files) {
      const filePath = path.join(catPath, file);
      const nameNoExt = file.replace(/\.[^/.]+$/, '');
      // Clean public_id: replace spaces, ampersands, and other special chars with underscores
      let cleanName = nameNoExt.replace(/[\s&?#\\%<>+]/g, '_');
      // Remove consecutive underscores
      cleanName = cleanName.replace(/_+/g, '_');
      const publicId = `apple_sheets/${category}/${cleanName}`;

      count++;
      process.stdout.write(`  [${count}/${total}] ${category}/${file} ... `);

      try {
        const cloudinaryUrl = await uploadFile(filePath, publicId);
        console.log('✅');

        data.push({
          id: `${category}-${cleanName}`,
          name: nameNoExt,
          category,
          image: cloudinaryUrl,
          price: 70
        });
      } catch (err) {
        console.log('❌ ' + err.message.substring(0, 100));
        data.push({
          id: `${category}-${cleanName}`,
          name: nameNoExt,
          category,
          image: '',
          price: 70
        });
      }
    }
  }

  fs.writeFileSync(dataOutputPath, JSON.stringify(data, null, 2));
  console.log(`\n✅ Done! ${count} images processed. data.json updated.`);
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
