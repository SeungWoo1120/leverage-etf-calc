/** @type {import('next').NextConfig} */
const nextConfig = {
  // 서버 없이 out/ 폴더로 정적 내보내기 → Vercel, GitHub Pages 어디든 올릴 수 있다.
  output: 'export',
  // GitHub Pages 프로젝트 페이지는 /레포이름 아래에 올라가므로 빌드 때 환경변수로 넘긴다.
  // Vercel처럼 도메인 루트에 올릴 때는 비워 두면 된다.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
};

export default nextConfig;
