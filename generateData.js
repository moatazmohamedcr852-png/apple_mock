import fs from 'fs';
import path from 'path';

const sheetsDir = path.join(process.cwd(), 'public', 'sheets');
const data = [];

const categories = fs.readdirSync(sheetsDir);

categories.forEach(category => {
  const categoryPath = path.join(sheetsDir, category);
  if (fs.statSync(categoryPath).isDirectory()) {
    const files = fs.readdirSync(categoryPath);
    files.forEach(file => {
      if (file.endsWith('.jpg') || file.endsWith('.png') || file.endsWith('.jpeg')) {
        data.push({
          id: `${category}-${file}`,
          name: file.replace(/\.[^/.]+$/, ""), // remove extension
          category: category,
          image: `/sheets/${category}/${file}`,
          price: 70
        });
      }
    });
  }
});

fs.writeFileSync(path.join(process.cwd(), 'src', 'data.json'), JSON.stringify(data, null, 2));
console.log('data.json generated successfully!');
