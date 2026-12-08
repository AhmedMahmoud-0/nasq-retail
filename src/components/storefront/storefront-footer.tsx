import Image from "next/image";
import Link from "next/link";
import { InstallAppCTA } from "@/components/pwa/install-app-cta";

export function StorefrontFooter() {
  return (
    <footer className="mt-16 border-t border-[#e8e1d8] bg-white">
      <section className="border-b border-[#e8e1d8] bg-[#f6f3ee]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <h2 className="text-sm font-bold text-[#292724]">استخدم نَسَق كتطبيق</h2>
            <p className="mt-1 text-xs leading-6 text-[#75695d]">ثبّت المتجر على جهازك للوصول إليه بسهولة.</p>
          </div>
          <InstallAppCTA />
        </div>
      </section>
      <div className="mx-auto grid w-full max-w-[1440px] gap-10 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        <div>
          <Link href="/" className="inline-flex items-center gap-2.5">
            <Image src="/brand-mark.svg" alt="" width={36} height={36} />
            <span className="text-xl font-bold text-[#292724]">نَسَق</span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-7 text-[#75695d]">
            قطع رجالية بتفاصيل بسيطة واختيارات متناسقة. اكتشف المجموعة وتصفح المنتجات المتاحة.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-bold text-[#292724]">تصفح المتجر</h2>
          <div className="mt-4 flex flex-col gap-3 text-sm text-[#75695d]">
            <Link href="/shop" className="hover:text-[#292724]">كل المنتجات</Link>
            <Link href="/#categories" className="hover:text-[#292724]">التصنيفات</Link>
            <Link href="/#new-arrivals" className="hover:text-[#292724]">وصل حديثًا</Link>
          </div>
        </div>
        <div>
          <h2 className="text-sm font-bold text-[#292724]">معلومات</h2>
          <div className="mt-4 flex flex-col gap-3 text-sm text-[#75695d]">
            <Link href="/account" className="hover:text-[#292724]">حساب العميل</Link>
            <Link href="/track-order" className="hover:text-[#292724]">تتبع طلب زائر</Link>
            <Link href="/register" className="hover:text-[#292724]">إنشاء حساب</Link>
            <Link href="/login" className="hover:text-[#292724]">تسجيل الدخول</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-[#e8e1d8] px-4 py-4 text-center text-xs text-[#75695d]">
        © {new Date().getFullYear()} نَسَق. جميع الحقوق محفوظة.
      </div>
    </footer>
  );
}
