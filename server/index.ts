import 'dotenv/config';
import { createApp } from './app';
import { openDatabase } from './db';
import { seedDemoDatabase } from './seed';

const port = Number(process.env.PORT || 3001);
const db = openDatabase();
seedDemoDatabase(db);

const app = createApp(db);

app.listen(port, '0.0.0.0', () => {
  console.log(`EL PAÑOL 360 API escuchando en http://localhost:${port}`);
});
