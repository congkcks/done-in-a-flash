# Kế hoạch phát triển Frontend VocabUp — Giai đoạn 02

**Trạng thái:** Chỉ phân tích và lập kế hoạch; chưa triển khai tính năng mới.  
**Ngày rà soát codebase:** 27/11/2026.

## 1. Phạm vi và kết luận

Giai đoạn 02 mở rộng VocabUp từ Dashboard một trang thành trải nghiệm học từ vựng có các luồng riêng: tra cứu từ, học thẻ, ôn tập, quiz, sổ tay và theo dõi tiến độ. Giữ nguyên Dashboard, tông Gamified Modern, font Be Vietnam Pro và các màu semantic hiện tại; chỉ nối thêm màn hình và tái sử dụng thành phần phù hợp.

**Phạm vi thực hiện:** Frontend, dữ liệu mẫu và lưu trạng thái mô phỏng trên trình duyệt qua repository.  
**Không thuộc phạm vi:** Backend, NestJS, PostgreSQL, API thật, xác thực tài khoản và trang quản trị.

### Nhận định chính

- Hiện chỉ có một trang `/` với Dashboard, lộ trình học và phần từ vựng xem nhanh; chưa có trang riêng cho sáu phân hệ còn lại (`src/routes/index.tsx:39-50, 134-280`).
- Repository Pattern đã có điểm bắt đầu qua `DashboardRepository`, nhưng chỉ cung cấp snapshot Dashboard và units theo cấp độ; dữ liệu mẫu và kiểu dữ liệu đang nằm chung một file (`src/features/dashboard/dashboard.repository.ts:5-48, 54-163`).
- Một số tương tác thực sự chạy được, nhưng nhiều chỉ số và hành vi vẫn là dữ liệu tĩnh hoặc mô phỏng. Không nên xem giao diện hiện có là chức năng hoàn chỉnh.
- Có thể phát triển tiếp mà không thiết kế lại Dashboard: giữ nguyên shell, điều hướng hiện tại và token màu; tách dần dữ liệu/nghiệp vụ sang repository theo miền.

## 2. Đánh giá hiện trạng theo phân hệ

| Phân hệ | Đang có | Mức hoàn thiện thực tế | Còn thiếu |
|---|---|---|---|
| Dashboard | Lời chào, mục tiêu, XP, streak, số từ, lộ trình, biểu đồ tuần và từ học gần đây. | Trang đang chạy; một số con số lấy từ snapshot cố định. | Số từ, XP gốc, streak, cấp độ và hoạt động tuần chưa được tính từ lịch sử sự kiện học. Ngày trong lời chào đang viết cố định. |
| A. Học từ vựng | 6 từ mẫu; có từ, IPA, từ loại, nghĩa, ví dụ và bản dịch. Dashboard chỉ hiển thị 4 từ (`src/features/dashboard/dashboard.repository.ts:79-135`; `src/routes/index.tsx:263-275, 318-334`). | Xem nhanh được; nút phát âm dùng Web Speech API nếu trình duyệt hỗ trợ. | Chưa có trang danh sách/chi tiết, tìm kiếm, bộ lọc, từ đồng nghĩa/trái nghĩa hay trạng thái tải/lỗi/rỗng. Chưa có tệp audio riêng. |
| B. Flashcard | Hộp thoại học tuần tự 5 từ đầu tiên; có thanh tiến độ, IPA, nghĩa, ví dụ, bản dịch và phát âm (`src/routes/index.tsx:34-37, 90-107, 284-305, 336-351`). | Luồng học thử chạy được, nhưng chưa phải flashcard hai mặt. | Nghĩa luôn hiện; chưa có lật thẻ, quay lại, lựa chọn nhớ/chưa nhớ có kết quả khác nhau, lịch sử từng từ hay lưu tiến độ từng phiên. Hai nút “Ôn lại” và “Đã nhớ” hiện cùng gọi một hành vi hoàn tất từ. |
| C. Ôn tập | Chưa có màn hình hoặc dữ liệu hàng đợi ôn. | Chưa triển khai. | Hàng đợi, bốn mức Again/Hard/Good/Easy, lịch ôn giả lập và kết quả mỗi lượt. |
| D. Quiz | Chưa có màn hình hoặc câu hỏi mẫu. | Chưa triển khai. | Bốn dạng câu hỏi, chấm điểm, màn kết quả và xem lại đáp án sai. |
| E. Sổ tay | Nút lưu/bỏ lưu bằng biểu tượng sao trên từ; danh sách ID được lưu vào `localStorage` (`src/routes/index.tsx:33-35, 62-74, 109-115, 318-334`). | Lưu và đọc lại danh sách từ đã đánh dấu trên cùng thiết bị. | Chưa có trang sổ tay, tìm kiếm/lọc, trạng thái nhớ, xem nhanh chi tiết hoặc xử lý dữ liệu lưu lỗi đầy đủ. |
| F. Trò chơi hóa | Dashboard hiển thị XP, cấp độ, streak và mục tiêu; hoàn tất buổi học thử cộng 40 XP (`src/routes/index.tsx:200-204, 118-129`). | Điểm thưởng thêm và mục tiêu trong ngày được lưu cục bộ; các chỉ số nền vẫn cố định. | Chưa có ngưỡng lên cấp, lịch sử XP, thành tựu/badge, điều kiện đạt và dữ liệu streak theo ngày. |
| G. Thống kê | Có các cột hoạt động tuần và bốn thẻ chỉ số Dashboard (`src/routes/index.tsx:200-232`). | Đang hiển thị được, nhưng nguồn dữ liệu tuần và phần lớn chỉ số là mock tĩnh. | Chưa có trang thống kê, lịch sử học theo ngày, kết quả Quiz, từ ghi nhớ/cần ôn hoặc bộ lọc thời gian. |

### Thành phần và nền tảng có thể tái sử dụng

- **Bố cục và điều hướng:** `.dashboard-shell`, `.dashboard-sidebar`, `.dashboard-content`, `.mobile-dashboard-nav`; giữ nguyên bố cục Desktop/Mobile hiện tại (`src/styles.css:170-220, 309-370`).
- **Thành phần cục bộ đang có:** `MetricCard`, `VocabularyRow`, `FlashcardWord` (`src/routes/index.tsx:310-351`). Tái sử dụng có chọn lọc; chuyển khỏi route Dashboard khi có đủ lý do, không cần viết lại trang cũ.
- **UI dùng chung:** `Button`, `Dialog`, `Progress` đang được dùng. Bộ UI cũng có `Input`, `Select`, `Tabs`, `Badge`, `Card`, `Chart`, `Tooltip` để cân nhắc cho màn mới (`src/components/ui/`).
- **Thiết kế:** dùng token semantic trong `src/styles.css` (xanh rừng, sage, vàng dịu; hỗ trợ dark mode), Be Vietnam Pro và các kiểu CSS Dashboard có sẵn (`src/styles.css:32-117, 170-379`). Không thêm bảng màu cục bộ để làm lại Dashboard.
- **Kiểm thử hiện có:** kiểm tra route `/` và một quy tắc giới hạn tiến độ bài học; chưa kiểm tra tương tác học/lưu từ hay các phân hệ mới (`src/test/app-routing.test.tsx`, `src/test/dashboard.repository.test.ts`).

## 3. Các vấn đề cần xử lý có kiểm soát

1. **Giữ nguyên và khóa phạm vi Dashboard:** trước khi mở rộng, thêm kiểm thử hồi quy cho lưu từ, mục tiêu, điểm thưởng và hộp thoại học; không thay cấu trúc hoặc màu Dashboard nếu không có lỗi cụ thể.
2. **Tách giao diện khỏi dữ liệu mẫu:** route hiện gọi `mockDashboardRepository` trực tiếp và đọc/ghi `localStorage`. Màn mới chỉ dùng interface; fixtures chỉ được repository mock truy cập. Giữ cách đọc storage an toàn sau hydration để tránh sai khác SSR.
3. **Thống nhất trạng thái từ:** từ vựng là dữ liệu dùng chung; trạng thái riêng của người học (đã lưu, mức nhớ, lần ôn cuối, lịch ôn tới) đặt trong tiến độ từ, không trộn vào nghĩa/IPA.
4. **Chốt quy tắc ngày trước khi cộng thống kê:** khóa mục tiêu hiện dựa trên ngày UTC (`new Date().toISOString()`), trong khi lời chào đang ghi ngày tĩnh. Giai đoạn nền tảng cần dùng một ngày địa phương nhất quán cho mục tiêu, streak và biểu đồ.
5. **Tách đánh giá khỏi thao tác chuyển thẻ:** không dùng chung một hành vi cho Again/Hard/Good/Easy hoặc “đã nhớ/chưa nhớ”; cập nhật tiến độ theo lựa chọn thực tế.
6. **Giữ số liệu có nguồn:** XP, cấp độ, streak, mục tiêu, hoạt động và thống kê phải được suy ra từ dữ liệu mock/sự kiện học đã lưu; không chỉ thay số tĩnh trên giao diện.
7. **Điều hướng theo trang:** hiện menu chính chỉ cuộn tới anchor trong Dashboard. Khi thêm màn, tạo route TanStack riêng cho từng màn và dùng điều hướng đã khai báo; không sửa `src/routeTree.gen.ts` vì đây là file sinh tự động.
8. **Ngăn cộng thưởng lặp:** cùng một phiên học thử hiện có thể chạy lại và tiếp tục cộng 5 từ cùng 40 XP. Ghi nhận hoàn tất theo phiên/sự kiện để không thưởng hai lần cho cùng kết quả.
9. **Ngôn ngữ tài liệu trợ năng:** giao diện bằng tiếng Việt nhưng `<html>` hiện khai báo `lang="en"` (`src/routes/__root.tsx:113-121`); sửa metadata ngôn ngữ trong bước nền tảng, không đổi thiết kế.

## 4. Danh sách màn hình và tương tác dự kiến

| Màn hình | Đường dẫn đề xuất | Chức năng và trạng thái cần có |
|---|---|---|
| Tổng quan hiện tại | `/` | Giữ nguyên; liên kết tới bài học, danh sách từ, sổ tay, ôn tập, quiz và thống kê. Hai anchor lộ trình/từ gần đây vẫn hoạt động. |
| Danh sách từ vựng | `/vocabulary` | Tìm theo từ/nghĩa; lọc theo cấp độ, chủ đề, từ loại và trạng thái; sắp xếp; phân trang hoặc tải thêm khi dataset tăng; mở chi tiết; phát âm; lưu/bỏ lưu. Có trạng thái rỗng và xóa bộ lọc. |
| Chi tiết từ | `/vocabulary/$wordId` | Hiển thị từ, IPA, từ loại, nghĩa tiếng Việt, ví dụ và bản dịch; danh sách đồng nghĩa/trái nghĩa nếu có; phát âm; lưu từ; liên kết học/ôn từ này; thông báo khi ID không tồn tại. |
| Buổi flashcard | `/flashcards` | Chọn bộ từ/bài học; hiện mặt trước; lật để xem nghĩa và ví dụ; nghe phát âm; đi trước/sau; đánh dấu nhớ/chưa nhớ; thanh tiến độ; tiếp tục phiên dở hoặc kết quả hoàn thành. Lưu tiến độ phiên trên thiết bị. |
| Ôn tập | `/review` | Danh sách đến hạn và số lượng; từng từ có Again, Hard, Good, Easy; sau mỗi lựa chọn hiển thị lịch gợi ý/tiến độ; màn tổng kết số từ và lượt đánh giá; mô phỏng lịch lặp ngắt quãng bằng ngày hẹn trong mock data. |
| Quiz | `/quiz` | Chọn/chạy câu hỏi: trắc nghiệm, điền từ, ghép từ-nghĩa, chọn từ hợp câu ví dụ; phản hồi đúng/sai; điểm và kết quả; xem từng đáp án sai; làm lại. Trộn câu hỏi có seed để kiểm thử ổn định. |
| Sổ tay | `/notebook` | Danh sách từ đã lưu; tìm kiếm/lọc theo đã nhớ, đang học, cần ôn; phát âm, mở xem nhanh chi tiết, bỏ lưu; trạng thái chưa có từ. |
| Thống kê & thành tựu | `/statistics` | Tổng từ đã học/ghi nhớ/cần ôn; hoạt động ngày/tuần; kết quả Quiz; tiến độ mục tiêu; XP, cấp độ, streak; danh sách badge đạt/chưa đạt và lịch sử hoạt động. Bộ lọc tuần/tháng nếu dữ liệu mock đủ. |

### Luồng điều hướng

```text
Dashboard
  ├─ Từ vựng → Danh sách → Chi tiết → Học flashcard / Lưu vào sổ tay
  ├─ Tiếp tục bài học → Flashcard → Kết quả → Dashboard
  ├─ Ôn tập → Đánh giá Again / Hard / Good / Easy → Tổng kết
  ├─ Quiz → Câu hỏi → Kết quả → Xem câu sai / Làm lại
  ├─ Sổ tay → Chi tiết từ / Bỏ lưu
  └─ Thống kê & thành tựu → Dashboard / hoạt động học
```

Trên Desktop, mở rộng sidebar hiện có; trên Tablet/Mobile, menu nhanh giữ số mục vừa đủ và có thể mở điều hướng đầy đủ bằng sheet/drawer. Không biến các trang mới thành những section nhồi vào Dashboard.

## 5. Repository và cấu trúc Mock Data đề xuất

### Nguyên tắc

- Màn hình phụ thuộc vào interface repository, không import fixture/mock data trực tiếp.
- Tách dữ liệu từ vựng chung khỏi tiến độ học của từng từ và khỏi lịch sử phiên.
- Giữ `DashboardRepository` hiện tại tương thích; chỉ mở rộng dữ liệu Dashboard khi tính năng mới đã có nguồn dữ liệu.
- Tạo adapter mock tập trung để đọc/ghi `localStorage` với version key, giá trị mặc định, xử lý JSON lỗi và hàm reset dữ liệu demo. Không gọi API hoặc thêm backend.
- Tách hàm nghiệp vụ thuần để có thể kiểm thử: tính lịch ôn, điểm Quiz, XP/cấp độ, phần trăm mục tiêu và số liệu thống kê.

### Kiểu dữ liệu cần có

```ts
type LearningStatus = "new" | "learning" | "remembered" | "due";
type ReviewRating = "again" | "hard" | "good" | "easy";

interface VocabularyEntry {
  id: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  meaning: string;
  example: string;
  translation: string;
  synonyms: string[];
  antonyms: string[];
  level: LearningLevel;
  topicId: string;
}

interface WordProgress {
  wordId: string;
  status: LearningStatus;
  saved: boolean;
  correctCount: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
}

interface StudySession {
  id: string;
  kind: "flashcard" | "review" | "quiz";
  itemIds: string[];
  completedItemIds: string[];
  startedAt: string;
  completedAt: string | null;
}
```

Bổ sung `QuizQuestion` phân biệt theo loại câu hỏi, `QuizAttempt` gồm đáp án đã chọn/đúng sai/điểm, `ReviewEvent` gồm mức đánh giá và ngày ôn tiếp theo, `LearningActivity` gồm ngày và sự kiện/XP, `Achievement` gồm điều kiện và trạng thái đạt. Lưu các kiểu này cùng interface repository theo feature; không cần một repository tổng hợp khổng lồ.

### Hợp đồng repository gợi ý

- `VocabularyRepository`: lấy danh sách theo truy vấn/lọc, lấy từ theo ID, và lấy danh sách trạng thái học.
- `NotebookRepository`: đọc từ đã lưu, tìm kiếm/lọc, cập nhật trạng thái lưu.
- `StudyRepository`: đọc/ghi phiên flashcard, ghi nhận đánh giá ôn, lấy từ đến hạn.
- `QuizRepository`: lấy câu hỏi mẫu, ghi nhận lượt làm và lấy kết quả/lịch sử.
- `ProgressRepository`: đọc tổng hợp hoạt động, XP, mục tiêu, streak, thống kê và thành tựu.

Mỗi interface có implementation mock; dữ liệu mẫu chỉ được implementation mock sử dụng. Tận dụng `VocabularyEntry` và `LearningLevel` hiện tại nếu không gây phá vỡ Dashboard.

## 6. Thành phần UI tái sử dụng hoặc cần tạo

### Tái sử dụng

- Shell/sidebar/mobile nav, header Dashboard, metric card và quy tắc CSS hiện tại.
- `VocabularyRow`/`FlashcardWord` làm cơ sở hiển thị từ; chỉnh thành thành phần dùng chung chỉ khi API props ổn định.
- `Button`, `Input`, `Select`, `Tabs`, `Badge`, `Card`, `Dialog`/`Drawer`, `Progress`, `Tooltip`, `Chart` từ bộ UI sẵn có.
- Token semantic, font Be Vietnam Pro, các breakpoint và hỗ trợ reduced motion từ `src/styles.css`.

### Cần tạo theo nhu cầu màn hình

- Tìm kiếm/bộ lọc từ; thẻ từ và bảng chi tiết; nút phát âm có trạng thái không hỗ trợ.
- Flashcard có lật mặt, điều hướng thẻ và đánh giá nhớ; thanh tiến độ phiên.
- Hàng đợi ôn tập, nút đánh giá 4 mức và tổng kết lượt.
- Các dạng câu hỏi Quiz, đồng hồ/tiến độ nếu phù hợp, kết quả và danh sách đáp án sai.
- Bộ lọc trạng thái sổ tay, xem nhanh từ; biểu đồ hoạt động, thẻ thống kê, lịch sử và huy hiệu.

Không bắt buộc tạo tất cả thành phần ngay từ đầu; ưu tiên thành phần nhỏ phục vụ ít nhất hai màn, tránh thêm framework/animation nặng khi CSS và bộ UI hiện tại đáp ứng được.

## 7. Chia task cho AI Coding Agent và tiêu chí nghiệm thu

| Task | Ưu tiên | Phụ thuộc | Tiêu chí nghiệm thu |
|---|---|---|---|
| T0. Bảo vệ Dashboard, chốt kiểu dữ liệu/repository, adapter mock có phiên bản và điều hướng đa màn | P0 | Không | Dashboard hiện tại vẫn hiển thị đúng; các thao tác đã có không mất dữ liệu cục bộ; trang mới đọc qua repository interface; dữ liệu storage hỏng có fallback an toàn; ngày mục tiêu dùng quy ước địa phương thống nhất; khai báo đúng ngôn ngữ trang; có kiểm thử cho lưu trữ và không thưởng trùng cùng phiên. |
| T1. Danh sách và chi tiết từ vựng | P0 | T0 | Tìm kiếm theo từ/nghĩa và bộ lọc trả đúng kết quả; mở chi tiết đúng ID; hiển thị đầy đủ trường bắt buộc và tùy chọn đồng/trái nghĩa; nút phát âm/lưu hoạt động; xử lý từ không tồn tại, rỗng và không hỗ trợ phát âm. |
| T2. Flashcard | P0 | T0, T1 | Nghĩa ẩn ban đầu và hiện khi lật; nghe, trước/sau, nhớ/chưa nhớ tạo trạng thái khác nhau; tiến độ đúng và không vượt số thẻ; có thể tiếp tục sau tải lại; kết quả cuối phản ánh câu trả lời thật, không cộng hoàn tất khi chỉ bấm “ôn lại” và không trao lại phần thưởng cho cùng phiên đã hoàn tất. |
| T3. Sổ tay | P1 | T0, T1 | Danh sách phản ánh trạng thái đã lưu hiện tại; tìm kiếm/lọc theo ba trạng thái đúng; bỏ lưu cập nhật ngay và còn đúng sau tải lại; xem nhanh/mở chi tiết; empty state có đường quay lại danh sách từ. |
| T4. Ôn tập và lặp lại ngắt quãng giả lập | P1 | T0, T2 | Từ đến hạn lấy theo dữ liệu mock; đủ bốn lựa chọn; mỗi lựa chọn cập nhật đúng trạng thái/ngày ôn tiếp theo; tổng kết số từ và loại đánh giá chính xác; các khoảng lịch ôn là hàm thuần có kiểm thử giá trị cụ thể. |
| T5. Quiz bốn dạng và xem lại đáp án | P1 | T0, T1 | Có trắc nghiệm, điền khuyết, ghép từ-nghĩa, chọn từ theo câu ví dụ; chấm đúng/sai; kết quả khớp câu trả lời; xem lại câu sai; làm lại được; kết quả lưu trong lịch sử mock. |
| T6. Gamification và trang thống kê | P1 | T0, T2, T4, T5 | XP/level, mục tiêu và streak suy ra từ lịch sử; hiển thị từ đã học/ghi nhớ/cần ôn; biểu đồ theo ngày/tuần và Quiz có nhãn/tổng số chính xác; badge đạt/chưa đạt có điều kiện hiển thị được; Dashboard cũ chỉ nhận dữ liệu tổng hợp đã xác định. |
| T7. Kiểm thử hồi quy, khả năng dùng trên thiết bị và hoàn thiện trạng thái | P2 | T1–T6 | Luồng học/lưu/ôn/quiz chạy từ Dashboard đến kết quả; layout không tràn ở Mobile 360px, Tablet 768px và Desktop; thao tác bàn phím/focus/ARIA cho nút và trạng thái; có empty/error/completed state; không có lỗi console; test suite và build đạt. |

### Gợi ý giao việc cho agent

1. **Agent nền tảng:** chỉ làm T0, rà soát kiểm thử hồi quy Dashboard và hợp đồng repository; các agent khác chờ hợp đồng được duyệt.
2. **Agent từ vựng:** làm T1 và T3 sau T0; không thay đổi Dashboard ngoài liên kết điều hướng.
3. **Agent học tập:** làm T2 và T4, dùng repository/kiểu dữ liệu đã chốt; kiểm thử các quy tắc đánh giá và lịch ôn.
4. **Agent quiz:** làm T5 độc lập sau T0/T1; dùng dữ liệu mẫu ổn định để kết quả có thể kiểm thử.
5. **Agent tiến độ/QA:** làm T6 sau khi session/review/quiz có sự kiện; cuối cùng chạy T7. Không cho nhiều agent sửa đồng thời cùng route hoặc cùng file repository.

## 8. Ưu tiên và thời gian ước tính

Ước tính cho một AI Coding Agent theo chuỗi phụ thuộc, gồm triển khai Frontend, dữ liệu mẫu và kiểm tra; không bao gồm thời gian chờ duyệt hoặc thay đổi yêu cầu.

| Giai đoạn | Task | Ước tính |
|---|---|---:|
| P0 — Nền tảng và học từ | T0–T2 | 3–4 ngày làm việc |
| P1 — Sổ tay, ôn, quiz, tiến độ | T3–T6 | 4–6 ngày làm việc |
| P2 — Kiểm thử hồi quy và polish | T7 | 1 ngày làm việc |
| **Tổng dự kiến** | **T0–T7** | **8–11 ngày làm việc** |

T3 và T5 có thể bắt đầu song song sau khi T0 hoàn tất; T6 cần dữ liệu sự kiện ổn định từ T2/T4/T5. Nếu chỉ cần bản demo sớm, dừng sau P0 với danh sách từ, chi tiết từ và flashcard hoạt động; không bỏ kiểm thử hồi quy Dashboard.

## 9. Tiêu chí nghiệm thu chung cho giai đoạn

- Tất cả nội dung và nhãn giao diện bằng tiếng Việt; giữ tên nút Again/Hard/Good/Easy theo yêu cầu sản phẩm hoặc kèm giải nghĩa tiếng Việt dễ hiểu.
- Desktop, Tablet và Mobile dùng được; không tràn chữ/nút, không che nội dung bởi menu cố định.
- UI chỉ đọc dữ liệu qua repository interface; mock repository là nguồn duy nhất của fixtures; không có API/backend.
- Thao tác lưu, tiến độ phiên, ôn, Quiz và mục tiêu tồn tại sau tải lại trong cùng trình duyệt; có trạng thái rỗng/lỗi phù hợp.
- Phát âm dùng khả năng trình duyệt sẵn có và thông báo rõ nếu không hỗ trợ; không giả vờ phát audio thật khi không có tệp audio.
- Các số liệu thống kê khớp sự kiện học mẫu; quy tắc đánh giá/lịch ôn/XP có unit test với giá trị cụ thể.
- Dashboard, lộ trình A1–TOEIC và luồng học thử hiện có vẫn hoạt động; không đổi palette/font hoặc thiết kế lại nếu không có lý do kỹ thuật.
- Route mới có metadata tiếng Việt riêng; không sửa file route tree sinh tự động.

## 10. Ngoài phạm vi giai đoạn 02

Không kết nối backend, tài khoản, đồng bộ nhiều thiết bị, thanh toán, API, NestJS, PostgreSQL, trang quản trị, nội dung audio thu âm hoặc hệ thống lặp lại ngắt quãng dùng mô hình khoa học đầy đủ. Những phần này chỉ được cân nhắc sau khi giao diện và hợp đồng repository mock được duyệt.