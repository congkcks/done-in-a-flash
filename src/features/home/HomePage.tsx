import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Check,
  Flame,
  GraduationCap,
  LibraryBig,
  Menu,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Volume2,
  X,
} from "lucide-react";

import { VocabUpSymbol } from "@/components/brand/VocabUpBrand";
import { Button } from "@/components/ui/button";
import studyBooks from "@/assets/vocabup-study-books.png";

const learningPaths = [
  { level: "A1", title: "Greetings & Introductions", detail: "Bắt đầu từ những cuộc trò chuyện đầu tiên." },
  { level: "A1", title: "Food & Drinks", detail: "Gọi món, nói về hương vị và nguyên liệu." },
  { level: "A2", title: "Travel Essentials", detail: "Tự tin hơn trong những chuyến đi." },
  { level: "TOEIC", title: "Office & Meetings", detail: "Từ vựng thực tế cho môi trường công việc." },
];

export function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <div className="home-site" id="home">
      <header className="home-header">
        <div className="home-header-inner">
          <Link to="/" className="home-brand" aria-label="VocabUp — Trang chủ" onClick={closeMenu}>
            <VocabUpSymbol className="size-8" />
            <span>VocabUp<span className="home-brand-dot">.</span></span>
          </Link>

          <Button
            className="home-menu-toggle"
            variant="outline"
            size="icon"
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X /> : <Menu />}
          </Button>

          <nav className={`home-nav${menuOpen ? " is-open" : ""}`} aria-label="Điều hướng chính">
            <a href="#home" aria-current="page" onClick={closeMenu}>Trang chủ</a>
            <a href="#learning-path" onClick={closeMenu}>Lộ trình</a>
            <Link to="/dashboard" onClick={closeMenu}>Trải nghiệm</Link>
            <a href="#how-it-works" onClick={closeMenu}>Cách học</a>
            <Link className="home-mobile-start" to="/dashboard" onClick={closeMenu}>
              Bắt đầu học <ArrowRight aria-hidden="true" />
            </Link>
          </nav>

          <div className="home-header-actions">
            <Button asChild size="lg" className="home-cta-button">
              <Link to="/dashboard">Bắt đầu học <ArrowRight aria-hidden="true" /></Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-hero-inner">
            <div className="home-hero-copy">
              <p className="home-eyebrow"><GraduationCap aria-hidden="true" /> Học từ vựng, đi xa hơn</p>
              <h1 id="home-title">Mỗi từ vựng mới,<br /><span>một bước tiến</span><br />gần hơn đến tiếng Anh thành thạo.</h1>
              <p className="home-hero-description">
                Xây dựng vốn từ vựng tiếng Anh với lộ trình rõ ràng, bài tập tương tác và phương pháp ôn tập giúp bạn ghi nhớ lâu hơn.
              </p>
              <div className="home-hero-actions">
                <Button asChild size="lg" className="home-cta-button">
                  <Link to="/dashboard"><Play className="fill-current" aria-hidden="true" /> Bắt đầu hành trình <ArrowRight aria-hidden="true" /></Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="home-secondary-button">
                  <a href="#how-it-works">Khám phá cách học <ArrowDown aria-hidden="true" /></a>
                </Button>
              </div>
              <p className="home-hero-note"><ShieldCheck aria-hidden="true" /> Có thể học thử ngay, không cần tạo tài khoản</p>
            </div>

            <div className="home-hero-visual" aria-label="Thẻ từ vựng mẫu cùng sách học tiếng Anh">
              <img className="home-study-books" src={studyBooks} alt="Sách học tiếng Anh mở giữa những chiếc lá xanh" width={1200} height={1024} fetchPriority="high" />
              <article className="home-flashcard" aria-label="Thẻ học mẫu: fresh">
                <div className="home-flashcard-header">
                  <span className="home-flashcard-brand"><BookOpenCheck aria-hidden="true" /> Flashcard</span>
                  <span className="home-flashcard-count">01 / 03</span>
                  <span className="home-bookmark-mark"><BookOpen aria-hidden="true" /></span>
                </div>
                <span className="home-word-level">Adjective · A1</span>
                <div className="home-word-line">
                  <h2>fresh</h2>
                  <span className="home-word-ipa">/freʃ/</span>
                  <span className="home-word-sound" aria-label="Phát âm mẫu"><Volume2 aria-hidden="true" /></span>
                </div>
                <div className="home-word-meaning">
                  <p>Nghĩa tiếng Việt</p>
                  <strong>tươi, mới</strong>
                  <em>“I like fresh fruit for breakfast.”</em>
                </div>
                <div className="home-flashcard-progress">
                  <span><Check aria-hidden="true" /> Đã nhớ hôm nay</span>
                  <span className="home-progress-track"><i /></span>
                  <strong>6 / 10</strong>
                </div>
              </article>
              <div className="home-float-badge home-xp-badge">
                <span className="home-badge-icon home-badge-gold"><Star aria-hidden="true" /></span>
                <span>Hôm nay<strong>+40 XP</strong></span>
              </div>
              <div className="home-float-badge home-streak-badge">
                <span className="home-badge-icon home-badge-sage"><Flame aria-hidden="true" /></span>
                <span>Chuỗi học<strong>7 ngày</strong></span>
              </div>
            </div>
          </div>
        </section>

        <section className="home-level-band" aria-label="Các cấp độ học">
          <div className="home-level-inner">
            <div className="home-level-intro"><BookOpen aria-hidden="true" /><span>Lộ trình rõ ràng,<br />từ cơ bản đến nâng cao</span></div>
            <div className="home-level-list"><span>A1</span><span>A2</span><span>B1</span><span>TOEIC</span></div>
            <div className="home-level-detail"><span>4 cấp độ</span><span>Học theo mục tiêu của bạn</span></div>
          </div>
        </section>

        <section className="home-benefits" aria-label="Điểm nổi bật của VocabUp">
          <div className="home-benefit">
            <span className="home-benefit-icon"><Target aria-hidden="true" /></span>
            <div><h2>Lộ trình học khoa học</h2><p>Từ nền tảng đến nâng cao</p></div>
          </div>
          <div className="home-benefit">
            <span className="home-benefit-icon"><Sparkles aria-hidden="true" /></span>
            <div><h2>Ghi nhớ lâu dài</h2><p>Ôn tập từ vựng theo nhịp học</p></div>
          </div>
          <div className="home-benefit">
            <span className="home-benefit-icon"><LibraryBig aria-hidden="true" /></span>
            <div><h2>Lưu từ yêu thích</h2><p>Gom từ hay vào sổ tay</p></div>
          </div>
          <div className="home-benefit">
            <span className="home-benefit-icon"><Check aria-hidden="true" /></span>
            <div><h2>Theo dõi tiến độ</h2><p>Biết rõ từng bước tiến bộ</p></div>
          </div>
        </section>

        <section className="home-method" id="how-it-works" aria-labelledby="method-title">
          <div className="home-method-inner">
            <div className="home-method-copy">
              <p className="home-overline">Một cách học khác</p>
              <h2 id="method-title">Đừng chỉ học thêm từ mới.<br /><span>Hãy biến chúng thành vốn từ của bạn.</span></h2>
              <p>Không cần học thật nhiều trong một ngày. Hãy quay lại đúng lúc, hiểu từ trong ngữ cảnh và dùng nó khi cần.</p>
              <Link className="home-text-link" to="/dashboard">Xem cách VocabUp hoạt động <ArrowRight aria-hidden="true" /></Link>
            </div>
            <div className="home-method-steps">
              <div><span>01</span><strong>Học có chủ đích</strong><p>Chọn từ phù hợp với mục tiêu.</p></div>
              <div><span>02</span><strong>Luyện có ngữ cảnh</strong><p>Nghe, đọc và ghi nhớ từ mới.</p></div>
              <div><span>03</span><strong>Ôn tập đều đặn</strong><p>Quay lại đúng lúc để nhớ lâu hơn.</p></div>
            </div>
          </div>
        </section>

        <section className="home-path-section" id="learning-path" aria-labelledby="path-title">
          <div className="home-section-heading">
            <div>
              <p className="home-overline home-overline-dark">Lộ trình học cá nhân hóa</p>
              <h2 id="path-title">Phù hợp với<br /><span>mục tiêu của bạn.</span></h2>
              <p>Từ giao tiếp hàng ngày đến luyện thi, chọn chủ đề và bắt đầu theo nhịp của riêng mình.</p>
              <Button asChild className="home-cta-button home-small-cta">
                <Link to="/dashboard">Khám phá lộ trình <ArrowRight aria-hidden="true" /></Link>
              </Button>
            </div>
            <div className="home-path-grid">
              {learningPaths.map((path, index) => (
                <article className="home-path-card" key={path.title}>
                  <span className="home-path-number">0{index + 1}</span>
                  <span className="home-path-level">{path.level}</span>
                  <BookOpen className="home-path-icon" aria-hidden="true" />
                  <h3>{path.title}</h3>
                  <p>{path.detail}</p>
                  <Link to="/dashboard" className="home-path-link" aria-label={`Mở lộ trình ${path.title}`}>
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="home-process" aria-labelledby="process-title">
          <div className="home-process-heading">
            <p className="home-overline home-overline-dark">Bắt đầu thật dễ dàng</p>
            <h2 id="process-title">Học thông minh,<br /><span>hiệu quả hơn.</span></h2>
            <p>Chỉ với vài bước đơn giản, bạn đã có thể bắt đầu hành trình chinh phục từ vựng của mình.</p>
            <Button asChild className="home-cta-button home-small-cta">
              <Link to="/dashboard">Học thử ngay <ArrowRight aria-hidden="true" /></Link>
            </Button>
          </div>
          <div className="home-process-steps">
            <article className="home-process-step">
              <span className="home-step-number">1</span>
              <span className="home-step-icon"><BookOpenCheck aria-hidden="true" /></span>
              <h3>Học từ mới</h3>
              <p>Khám phá từ vựng theo chủ đề và trình độ.</p>
            </article>
            <ArrowRight className="home-step-arrow" aria-hidden="true" />
            <article className="home-process-step">
              <span className="home-step-number">2</span>
              <span className="home-step-icon"><Check aria-hidden="true" /></span>
              <h3>Luyện tập</h3>
              <p>Củng cố kiến thức qua những dạng bài tập.</p>
            </article>
            <ArrowRight className="home-step-arrow" aria-hidden="true" />
            <article className="home-process-step">
              <span className="home-step-number">3</span>
              <span className="home-step-icon"><Target aria-hidden="true" /></span>
              <h3>Ôn tập thông minh</h3>
              <p>Ghi nhớ lâu dài với lộ trình cá nhân hóa.</p>
            </article>
          </div>
        </section>

        <section className="home-cta-band" aria-label="Bắt đầu học cùng VocabUp">
          <span className="home-cta-book"><BookOpen aria-hidden="true" /></span>
          <div><h2>Sẵn sàng bắt đầu hành trình học từ vựng?</h2><p>Khám phá ngay hôm nay để tiến bộ thêm mỗi ngày.</p></div>
          <Button asChild variant="secondary" size="lg" className="home-cta-light">
            <Link to="/dashboard">Bắt đầu học ngay <ArrowRight aria-hidden="true" /></Link>
          </Button>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-footer-main">
          <Link to="/" className="home-brand home-footer-brand" aria-label="VocabUp — Trang chủ">
            <VocabUpSymbol className="size-8" tone="dark" />
            <span>VocabUp<span className="home-brand-dot">.</span></span>
          </Link>
          <nav className="home-footer-nav" aria-label="Liên kết cuối trang">
            <a href="#how-it-works">Cách học</a><a href="#learning-path">Lộ trình</a><Link to="/dashboard">Trải nghiệm</Link><Link to="/donate">Ủng hộ</Link>
          </nav>
          <p className="home-footer-note">Học thông minh — Tiến bộ mỗi ngày.</p>
        </div>
        <div className="home-footer-bottom"><span>© 2026 VocabUp</span><span>Học từ vựng theo nhịp của bạn</span></div>
      </footer>
    </div>
  );
}