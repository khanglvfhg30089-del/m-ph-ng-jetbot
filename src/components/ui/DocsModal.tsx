/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { X, BookOpen, Cpu, SatelliteDish, CheckCircle2, Shield, Compass } from 'lucide-react';

interface DocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DocsModal: React.FC<DocsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 animate-fadeIn">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-4xl max-h-[85vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Tài Liệu Dự Án JetBot 5D Simulator - CMU Lớp 10A
              </h2>
              <p className="text-xs text-slate-400">
                Nghiên cứu nguyên lý, cấu tạo phần cứng và mô phỏng 5D Robot AI tự hành
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-slate-300 text-xs leading-relaxed">
          {/* Section 1: Project Overview */}
          <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 p-5 rounded-2xl">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-900 text-emerald-300 border border-emerald-700">
              CMU Robotics Curriculum 10A — Mô Phỏng 5D Đa Bản Đồ
            </span>
            <h3 className="text-base font-extrabold text-white mt-2">
              Mục Tiêu &amp; Tiêu Chuẩn JetBot 5D Simulator
            </h3>
            <p className="mt-1 text-slate-300">
              JetBot 5D Simulator kết hợp không gian 3D PBR chân thực, dòng thời gian 4D sống động (robot AGV, xe đua AI, drone khảo sát, xe trượt Santa) và vật lý đa giác quan 5D (độ dốc, độ bám mặt sàn, gia tốc G, độ trượt lốp, thời tiết, rung chấn haptic và âm thanh động cơ), với 6 thế giới 200m × 200m độc lập.
            </p>
          </div>

          {/* Section 1.5: 6 Simulation Worlds */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <div className="bg-slate-950 p-3 rounded-xl border border-emerald-500/30 space-y-1">
              <div className="text-[11px] font-bold text-emerald-400">Map Gốc — Đô Thị &amp; Đua CMU</div>
              <p className="text-[11px] text-slate-400">Sa hình 200m × 200m với đại lộ vành đai, trạm sạc EV, cầu dốc 3D và xe tuần tra AGV.</p>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-600/40 space-y-1">
              <div className="text-[11px] font-bold text-slate-200">Map 1 — Căn Cứ Mặt Trăng</div>
              <p className="text-[11px] text-slate-400">Trọng lực thấp 0.16G, hố thiên thạch, trạm Apollo, Trái Đất trên nền sao đêm.</p>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-cyan-500/30 space-y-1">
              <div className="text-[11px] font-bold text-cyan-400">Map 2 — Vực Thẳm Đáy Biển</div>
              <p className="text-[11px] text-slate-400">Áp suất 40m dưới nước, san hô phát quang, tảo biển, bọt khí và tàu ngầm thám hiểm.</p>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-lime-500/30 space-y-1">
              <div className="text-[11px] font-bold text-lime-400">Map 3 — Thảo Nguyên Xanh</div>
              <p className="text-[11px] text-slate-400">Đồi cỏ nhấp nhô tự nhiên, cây sồi &amp; thông, cối xay gió, mây trôi và drone khảo sát.</p>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-rose-500/30 space-y-1">
              <div className="text-[11px] font-bold text-rose-400">Map 4 — Trường Đua Grand Prix 5D</div>
              <p className="text-[11px] text-slate-400">Đường đua F1 nhựa đường bám cao 106%, gờ kerb đỏ-trắng, cổng LED, khán đài và xe đua AI 4D.</p>
            </div>
            <div className="bg-slate-950 p-3 rounded-xl border border-red-500/30 space-y-1">
              <div className="text-[11px] font-bold text-red-400">Map 5 — Rừng Thông Giáng Sinh 5D</div>
              <p className="text-[11px] text-slate-400">Đồi tuyết phủ (-6°C), cabin gỗ, cây thông đèn sao, tuyết rơi 5D và xe trượt Santa 4D.</p>
            </div>
          </div>

          {/* Section 2: 3 Core Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-950 text-emerald-400 flex items-center justify-center font-bold">
                1
              </div>
              <h4 className="font-bold text-slate-200">Hệ Dẫn Động Vi Sai & Địa Hình 3D</h4>
              <p className="text-slate-400 text-[11px]">
                JetBot chuyển hướng bằng chênh lệch tốc độ giữa 2 bánh xe chủ động trái và phải (Differential Drive Kinematics), tự thích ứng độ bám theo từng loại bản đồ và thời tiết 5D.
              </p>
            </div>

            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-950 text-cyan-400 flex items-center justify-center font-bold">
                2
              </div>
              <h4 className="font-bold text-slate-200">Cảm Biến RPLIDAR 360°</h4>
              <p className="text-slate-400 text-[11px]">
                Cụm cảm biến laser quay liên tục 360 độ bằng động cơ và dây đai riêng, đo khoảng cách đến vật cản theo thời gian thực để tránh va chạm cả vật tĩnh lẫn robot tuần tra 4D.
              </p>
            </div>

            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-purple-950 text-purple-400 flex items-center justify-center font-bold">
                3
              </div>
              <h4 className="font-bold text-slate-200">Thị Giác AI & Bám Vạch Pure-Pursuit</h4>
              <p className="text-slate-400 text-[11px]">
                Camera CSI Sony IMX219 8MP góc rộng 160° truyền tín hiệu vào NVIDIA Jetson Nano để bám tuyến đường trên cả 6 bản đồ 5D và tự né vật cản bằng thuật toán Follow-The-Gap.
              </p>
            </div>
          </div>

          {/* Section 3: Hardware Specifications */}
          <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-3">
            <h4 className="font-bold text-emerald-400 text-sm flex items-center">
              <Cpu className="w-4 h-4 mr-2" /> 7 Cụm Phần Cứng Chuẩn Thực Tế Trên JetBot
            </h4>
            <div className="space-y-2.5">
              <div className="flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-200">Truyền động:</strong> 2 bánh xe mâm xanh dương metallic 10 chấu lốp cao su gai nổi gắn trực tiếp trục động cơ giảm tốc TT Motor 1:48.
                </div>
              </div>
              <div className="flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-200">Điều khiển & Nguồn:</strong> Bo mạch mở rộng Waveshare tích hợp IC điều khiển động cơ I2C TB6612FNG, khay 3 cell pin 18650 Li-ion 12.6V, màn hình OLED 0.91&quot;, công tắc nguồn & giắc sạc DC.
                </div>
              </div>
              <div className="flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-200">Xử lý AI & Cổng kết nối tầng đỉnh:</strong> Bo mạch NVIDIA Jetson Nano 128 nhân CUDA kèm quạt tản nhiệt PWM; phía sau tích hợp cụm cổng kết nối GPIO 40-pin, USB 3.0, RJ45, HDMI và nút nguồn/cài đặt.
                </div>
              </div>
              <div className="flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-200">Cảm biến & Kết nối:</strong> Cụm RPLIDAR 360° dây đai trên đỉnh; Camera AI Sony IMX219 góc rộng 160° cáp dẹp phía trước; cặp anten Wi-Fi & Bluetooth băng tần kép phía sau.
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Control Guide */}
          <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-3">
            <h4 className="font-bold text-cyan-400 text-sm flex items-center">
              <Compass className="w-4 h-4 mr-2" /> Hướng Dẫn Điều Khiển & Phím Tắt
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
              <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                <span className="text-emerald-400 font-bold block mb-1">Di Chuyển Robot:</span>
                <p className="text-slate-300">Phím <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">W</kbd> / <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">↑</kbd>: Tiến tới</p>
                <p className="text-slate-300">Phím <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">S</kbd> / <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">↓</kbd>: Lùi lại</p>
                <p className="text-slate-300">Phím <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">A</kbd> / <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">←</kbd>: Rẽ trái</p>
                <p className="text-slate-300">Phím <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">D</kbd> / <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">→</kbd>: Rẽ phải</p>
                <p className="text-slate-300">Phím <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">Space</kbd>: Dừng khẩn cấp</p>
              </div>

              <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                <span className="text-cyan-400 font-bold block mb-1">Góc Nhìn & Bóc Tách:</span>
                <p className="text-slate-300">Phím <kbd className="bg-slate-800 px-1 py-0.5 rounded border border-slate-700">H</kbd>: Ẩn/Hiện thanh điều khiển</p>
                <p className="text-slate-300">Chuột trái + Kéo: Xoay tự do 360°</p>
                <p className="text-slate-300">Cuộn chuột: Thu phóng camera</p>
                <p className="text-slate-300">Nhấp vào linh kiện 3D: Xem thông số</p>
                <p className="text-slate-300">Thanh trượt Bóc Tách: Tách rời các tầng</p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 flex justify-end bg-slate-900/90">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-xl text-xs transition shadow-md shadow-emerald-600/20"
          >
            Đã Hiểu & Quay Lại Mô Phỏng
          </button>
        </div>
      </div>
    </div>
  );
};
