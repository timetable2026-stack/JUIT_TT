import { entityRoute } from "@/components/entityRoute";

// Built on the first visit, then served from cache; a publish rebuilds it (lib/refresh.ts).
// The empty list is what turns caching on: without it Next.js renders the page on every visit.
export const revalidate = 300;
export const generateStaticParams = () => [];

const route = entityRoute("faculty");
export const generateMetadata = route.generateMetadata;
export default route.Page;
