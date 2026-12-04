/*
 * The toolkit (components/Toolkit.jsx): what I use, in four groups, languages first. Each tool has
 * its logo (in its own colours, public/icons), what I use it for, and the work it's in. `in` lists
 * only what's certain; with none, the note shows what it's for alone. Edit freely.
 */
const tool = (key, name, use, inWork = []) => ({ key, name, use, in: inWork, src: `/icons/${key}.svg` })

export const TOOL_GROUPS = [
  {
    name: 'Languages',
    tools: [
      tool('cpp', 'C++', 'speed, systems, interpreters', ['Zuban']),
      tool('java', 'Java', 'object-oriented design'),
      tool('python', 'Python', 'data, scripts, algorithms'),
      tool('typescript', 'TypeScript', 'typed interfaces'),
      tool('javascript', 'JavaScript', 'the web, end to end'),
    ],
  },
  {
    name: 'To build with',
    tools: [
      tool('react', 'React', 'interfaces', ['this site']),
      tool('nextjs', 'Next.js', 'full-stack web apps'),
      tool('nodejs', 'Node.js', 'servers and tooling'),
      tool('threejs', 'Three.js', 'real-time 3D', ['Divinity']),
      tool('electron', 'Electron', 'desktop apps', ['Divinity']),
      tool('tailwindcss', 'Tailwind CSS', 'styling at speed', ['this site']),
    ],
  },
  {
    name: 'Data and shipping',
    tools: [
      tool('mysql', 'MySQL', 'relational data'),
      tool('supabase', 'Supabase', 'realtime backends', ['DrawBee']),
      tool('vercel', 'Vercel', 'shipping', ['Ignition', 'DNA Align', 'Incandescent']),
      tool('github', 'GitHub', 'versions and collaboration', ['DrawBee', 'Divinity', 'TD-Replica']),
    ],
  },
  {
    name: 'Workbench',
    tools: [
      tool('vscode', 'VS Code', 'where the code gets written'),
      tool('claude', 'Claude', 'a second pair of hands', ['this site']),
      tool('antigravity', 'Antigravity', 'agentic coding'),
    ],
  },
]
