import { origenesCors } from './setup-app';

describe('origenesCors (CORS_ORIGIN)', () => {
  it('separa varios orígenes por coma y quita espacios', () => {
    expect(
      origenesCors(' https://a.vercel.app , http://localhost:5173 '),
    ).toEqual(['https://a.vercel.app', 'http://localhost:5173']);
  });

  it('tolera la barra final, una ruta copiada y comillas', () => {
    expect(
      origenesCors(
        'https://compu-mundo.vercel.app/,https://b.vercel.app/login,"https://c.vercel.app"',
      ),
    ).toEqual([
      'https://compu-mundo.vercel.app',
      'https://b.vercel.app',
      'https://c.vercel.app',
    ]);
  });

  it('ignora entradas vacías y conserva valores que no son URL', () => {
    expect(origenesCors('https://a.vercel.app,, ,otro/')).toEqual([
      'https://a.vercel.app',
      'otro',
    ]);
  });
});
