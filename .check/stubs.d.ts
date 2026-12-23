declare module "next" { export type Metadata = any; export type Viewport = any; export type MetadataRoute = any; export namespace MetadataRoute { type Sitemap = any[]; type Robots = any; type Manifest = any; } }
declare module "next/server" { export class NextResponse extends Response { static rewrite(u: any, i?: any): any; static next(i?: any): any; static json(b: any, i?: any): any; } export type NextRequest = Request & { nextUrl: URL & { clone(): any } }; }
declare module "next/cache" { export function revalidatePath(p: string): void; }
declare module "next/headers" { export function cookies(): any; }
declare module "next/og" { export class ImageResponse { constructor(e: any, o?: any); } }
declare module "nodemailer" { const x: any; export default x; }
declare module "resend" { export class Resend { constructor(k: string); batch: any; emails: any; } }
declare module "jszip" { const x: any; export default x; }
declare module "xlsx" { const x: any; export = x; }
declare module "imapflow" { export class ImapFlow { constructor(o: any); connect(): Promise<void>; logout(): Promise<void>; getMailboxLock(p: string): Promise<{ release(): void }>; search(q: any, o?: any): Promise<number[]>; fetchOne(seq: string, q: any, o?: any): Promise<any>; list(): Promise<any[]>; } }
declare module "mailparser" { export function simpleParser(src: any): Promise<any>; }
declare module "@supabase/supabase-js" { export function createClient(u: string, k: string, o?: any): any; }
declare module "*.css";
