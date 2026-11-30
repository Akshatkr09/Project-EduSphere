import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, type UserRole } from '@prisma/client';

const prisma = new PrismaClient();
const password = 'Learn@2026!';

async function main() {
  const accounts: Array<{ email: string; fullName: string; role: UserRole }> = [
    { email: 'learner@edusphere.local', fullName: 'Alex Morgan', role: 'LEARNER' },
    { email: 'instructor@edusphere.local', fullName: 'Jordan Lee', role: 'INSTRUCTOR' },
    { email: 'author@edusphere.local', fullName: 'Taylor Chen', role: 'COURSE_AUTHOR' },
    { email: 'assessor@edusphere.local', fullName: 'Sam Rivera', role: 'ASSESSOR' },
    { email: 'admin@edusphere.local', fullName: 'EduSphere Admin', role: 'ADMIN' },
  ];
  const passwordHash = await bcrypt.hash(password, 12);
  const users = new Map<string, string>();
  for (const account of accounts) {
    const user = await prisma.user.upsert({ where: { email: account.email }, update: { fullName: account.fullName, role: account.role, isActive: true }, create: { ...account, passwordHash } });
    users.set(account.role, user.id);
  }
  const instructorId = users.get('INSTRUCTOR')!;
  const authorId = users.get('COURSE_AUTHOR')!;
  await prisma.course.upsert({
    where: { slug: 'web-development-foundations' },
    update: { status: 'PUBLISHED' },
    create: {
      slug: 'web-development-foundations', title: 'Web Development Foundations',
      shortDescription: 'Build a clear mental model of the web, HTML, CSS and modern JavaScript.',
      description: 'A practical introduction to the building blocks of the modern web. Work through structured lessons and check your understanding as you go.',
      category: 'Development', level: 'BEGINNER', language: 'English', estimatedMinutes: 95,
      instructorId, authorId, status: 'PUBLISHED', publishedAt: new Date(),
      topics: { create: [
        { title: 'How the Web Works', position: 1, description: 'Understand browsers, servers and HTTP.', lessons: { create: [
          { title: 'The browser and the server', summary: 'A request-response tour of the web.', content: 'When you open a website, the browser sends a request to a server. The server responds with resources such as HTML, CSS, JavaScript and images. The browser parses these resources and renders the page. This request-response model is the foundation of the web.', position: 1, durationMinutes: 12, isPublished: true, isPreview: true },
          { title: 'HTTP requests and responses', summary: 'Methods, status codes and headers.', content: 'HTTP is a stateless application protocol. Methods such as GET and POST describe the intent of a request. Status codes communicate the outcome: 2xx indicates success, 4xx indicates a client-side issue and 5xx indicates a server-side failure. Headers carry metadata about the message.', position: 2, durationMinutes: 15, isPublished: true },
        ] } },
        { title: 'Building the Interface', position: 2, description: 'Structure and style accessible pages.', lessons: { create: [
          { title: 'Semantic HTML', summary: 'Give content meaningful structure.', content: 'Semantic HTML elements describe the purpose of content. Use main for primary content, nav for navigation, article for self-contained content and button for actions. Semantic structure improves accessibility, maintainability and search understanding.', position: 1, durationMinutes: 18, isPublished: true },
          { title: 'CSS layout fundamentals', summary: 'Use box model, flexbox and grid.', content: 'CSS controls presentation. The box model describes content, padding, border and margin. Flexbox is useful for one-dimensional layouts, while Grid is useful for two-dimensional layouts. Prefer responsive constraints over fixed widths.', position: 2, durationMinutes: 20, isPublished: true },
        ] } },
        { title: 'JavaScript Essentials', position: 3, description: 'Learn the basics of browser programming.', lessons: { create: [
          { title: 'Values, functions and events', summary: 'The building blocks of interactive pages.', content: 'JavaScript adds behavior to pages. Values represent data, functions package reusable behavior, and events let a page respond to user interaction. Keep state changes predictable and validate data at system boundaries.', position: 1, durationMinutes: 30, isPublished: true },
        ] } },
      ] },
      assessments: { create: [{ title: 'Web foundations knowledge check', instructions: 'Answer the questions to check your understanding. You need 60% to pass.', type: 'QUIZ', passingPercent: 60, maxAttempts: 3, isPublished: true, questions: { create: [
        { prompt: 'Which component sends an HTTP request when you open a website?', options: ['Browser', 'Database', 'Compiler', 'Operating system'], correctAnswer: 'Browser', explanation: 'The browser initiates the request to the server.', points: 1, position: 1 },
        { prompt: 'Which HTTP method is commonly used to retrieve a resource?', options: ['POST', 'GET', 'PATCH', 'DELETE'], correctAnswer: 'GET', explanation: 'GET requests a representation of a resource.', points: 1, position: 2 },
      ] } }] },
    },
  });
  console.info(`Seeded ${accounts.length} demo accounts and the sample course. Demo password: ${password}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
