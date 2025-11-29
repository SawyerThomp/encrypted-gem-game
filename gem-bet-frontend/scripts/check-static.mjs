import * as fs from "fs";
import * as path from "path";

const errors = [];

function checkDirectory(dir, relativePath = "") {
  const items = fs.readdirSync(dir, { withFileTypes: true });
  
  for (const item of items) {
    const fullPath = path.join(dir, item.name);
    const relPath = path.join(relativePath, item.name);
    
    if (item.isDirectory()) {
      // Check for dynamic routes
      if (item.name.includes("[") || item.name.includes("]")) {
        // Check if generateStaticParams exists
        const paramsFile = path.join(fullPath, "generateStaticParams.ts");
        const paramsFileTsx = path.join(fullPath, "generateStaticParams.tsx");
        if (!fs.existsSync(paramsFile) && !fs.existsSync(paramsFileTsx)) {
          errors.push(`Dynamic route ${relPath} missing generateStaticParams`);
        }
      }
      
      // Skip node_modules and .next
      if (item.name !== "node_modules" && item.name !== ".next" && item.name !== "out") {
        checkDirectory(fullPath, relPath);
      }
    } else if (item.isFile()) {
      // Check for server-only imports
      if (item.name.endsWith(".ts") || item.name.endsWith(".tsx")) {
        const content = fs.readFileSync(fullPath, "utf-8");
        
        // Check for forbidden imports
        const forbiddenPatterns = [
          /from\s+['"]next\/headers['"]/,
          /from\s+['"]server-only['"]/,
          /getServerSideProps/,
          /getStaticProps/,
          /getInitialProps/,
          /dynamic\s*=\s*['"]force-dynamic['"]/,
        ];
        
        for (const pattern of forbiddenPatterns) {
          if (pattern.test(content)) {
            errors.push(`File ${relPath} contains forbidden server-side code`);
            break;
          }
        }
      }
    }
  }
}

// Check app directory
const appDir = path.resolve("./app");
if (fs.existsSync(appDir)) {
  checkDirectory(appDir, "app");
}

// Check pages directory (if exists)
const pagesDir = path.resolve("./pages");
if (fs.existsSync(pagesDir)) {
  checkDirectory(pagesDir, "pages");
}

if (errors.length > 0) {
  console.error("\n❌ Static export check failed:\n");
  errors.forEach((error) => console.error(`  - ${error}`));
  process.exit(1);
} else {
  console.log("✅ Static export check passed");
}


