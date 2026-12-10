package com.f2r.payroll.service.impl;

import com.f2r.payroll.dto.AdvancePaymentDetail;
import com.f2r.payroll.dto.DailyWorkDetail;
import com.f2r.payroll.dto.EmployeeOverviewItem;
import com.f2r.payroll.dto.MonthlyOverviewResponse;
import com.f2r.payroll.dto.MonthlyPayrollResponse;
import com.f2r.payroll.dto.WorkScheduleSummaryResponse;
import com.f2r.payroll.entity.AdvancePayment;
import com.f2r.payroll.entity.Employee;
import com.f2r.payroll.entity.Timesheet;
import com.f2r.payroll.entity.WorkSchedule;
import com.f2r.payroll.repository.AdvancePaymentRepository;
import com.f2r.payroll.repository.EmployeeRepository;
import com.f2r.payroll.repository.TimesheetRepository;
import com.f2r.payroll.repository.WorkScheduleRepository;
import com.f2r.payroll.service.ReportService;
import com.f2r.payroll.service.WorkScheduleService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ReportServiceImpl implements ReportService {

    private static final BigDecimal TWO = BigDecimal.valueOf(2);

    private final EmployeeRepository employeeRepository;
    private final TimesheetRepository timesheetRepository;
    private final AdvancePaymentRepository advancePaymentRepository;
    private final WorkScheduleRepository workScheduleRepository;
    private final WorkScheduleService workScheduleService;

    private boolean isProfitShareEmployee(String employeeId) {
        return "phucnd".equals(employeeId) || "quantv".equals(employeeId);
    }

    private BigDecimal calculateTotalHalfTienCat(LocalDate startDate, LocalDate endDate) {
        List<Object[]> financials = workScheduleRepository.findMonthlyScheduleFinancials(startDate, endDate);
        BigDecimal totalHalfTienCat = BigDecimal.ZERO;

        for (Object[] row : financials) {
            BigDecimal unitPrice = row[0] != null ? (BigDecimal) row[0] : BigDecimal.ZERO;
            int quantity = row[1] != null ? ((Number) row[1]).intValue() : 0;
            BigDecimal mealAllowance = row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO;
            BigDecimal casualWage = row[3] != null ? (BigDecimal) row[3]
                    : (row[4] != null ? (BigDecimal) row[4] : BigDecimal.ZERO);
            BigDecimal luongNhanVien = row[5] != null ? (BigDecimal) row[5] : BigDecimal.ZERO;

            BigDecimal thanhTien = unitPrice.multiply(BigDecimal.valueOf(quantity));
            BigDecimal tienCat = thanhTien.subtract(luongNhanVien).subtract(casualWage).subtract(mealAllowance);
            if (tienCat.compareTo(BigDecimal.ZERO) != 0) {
                BigDecimal halfTienCat = tienCat.divide(TWO, RoundingMode.HALF_UP);
                totalHalfTienCat = totalHalfTienCat.add(halfTienCat);
            }
        }
        return totalHalfTienCat;
    }

    @Transactional(readOnly = true)
    public MonthlyPayrollResponse calculateMonthlyPayroll(String employeeId, int month, int year) {
        // Verify employee exists
        Employee emp = employeeRepository.findById(employeeId)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));

        LocalDate startDate = LocalDate.of(year, month, 1);
        LocalDate endDate = startDate.plusMonths(1);

        List<AdvancePayment> advances = advancePaymentRepository.findByEmployeeAndDateRange(employeeId, startDate, endDate);
        BigDecimal totalAdvance = advances.stream()
                .map(a -> a.getAmount() != null ? a.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<Timesheet> timesheets = timesheetRepository.findByEmployeeAndDateRange(employeeId, startDate, endDate);
        BigDecimal totalWage = timesheets.stream()
                .map(t -> t.getWage() != null ? t.getWage() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal actualReceived = totalWage.subtract(totalAdvance);

        List<DailyWorkDetail> workDetails = timesheets.stream()
                .map(t -> DailyWorkDetail.builder()
                        .scheduleId(t.getWorkSchedule() != null ? t.getWorkSchedule().getId() : null)
                        .workDate(t.getWorkSchedule() != null ? t.getWorkSchedule().getWorkDate() : null)
                        .shift(t.getWorkSchedule() != null ? t.getWorkSchedule().getShift() : "")
                        .wage(t.getWage())
                        .build())
                .collect(Collectors.toList());

        List<AdvancePaymentDetail> advanceDetails = advances.stream()
                .map(a -> AdvancePaymentDetail.builder()
                        .id(a.getId())
                        .amount(a.getAmount())
                        .advanceDate(a.getAdvanceDate())
                        .notes(a.getNotes())
                        .build())
                .collect(Collectors.toList());

        // Tự động chia đôi tiền cắt cho phucnd và quantv (1 query gộp duy nhất thay vì N+1)
        if (isProfitShareEmployee(employeeId)) {
            BigDecimal totalHalfTienCat = calculateTotalHalfTienCat(startDate, endDate);

            if (totalHalfTienCat.compareTo(BigDecimal.ZERO) > 0) {
                totalWage = totalWage.add(totalHalfTienCat);
                actualReceived = actualReceived.add(totalHalfTienCat);

                workDetails.add(DailyWorkDetail.builder()
                        .workDate(endDate.minusDays(1)) // Cuối tháng
                        .shift("TỔNG TIỀN CẮT THÁNG")
                        .wage(totalHalfTienCat)
                        .build());
            }

            // Sắp xếp lại theo ngày
            workDetails.sort(Comparator.comparing(DailyWorkDetail::getWorkDate, Comparator.nullsLast(Comparator.naturalOrder())));
        }

        return MonthlyPayrollResponse.builder()
                .employeeId(employeeId)
                .fullName(emp.getFullName())
                .phoneNumber(emp.getPhoneNumber())
                .month(month)
                .year(year)
                .totalWage(totalWage)
                .totalAdvance(totalAdvance)
                .actualReceived(actualReceived)
                .bankName(emp.getBankName())
                .bankAccountNumber(emp.getBankAccountNumber())
                .workDetails(workDetails)
                .advanceDetails(advanceDetails)
                .build();
    }

    @Transactional(readOnly = true)
    public MonthlyOverviewResponse getMonthlyOverview(int month, int year) {
        LocalDate startDate = LocalDate.of(year, month, 1);
        LocalDate endDate = startDate.plusMonths(1);

        List<WorkSchedule> schedules = workScheduleRepository.findByDateRangeWithDetails(startDate, endDate);
        List<WorkScheduleSummaryResponse> mappedSchedules = schedules.stream()
                .map(workScheduleService::mapToSummaryResponse)
                .collect(Collectors.toList());

        BigDecimal tongTienDam = mappedSchedules.stream().map(WorkScheduleSummaryResponse::getThanhTien).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal tongTienTraNhanVien = mappedSchedules.stream().map(WorkScheduleSummaryResponse::getLuongNhanVien).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal tongTienCat = mappedSchedules.stream().map(WorkScheduleSummaryResponse::getTienCat).reduce(BigDecimal.ZERO, BigDecimal::add);

        // Tổng lương nhân viên thuê ngoài
        BigDecimal tongLuongThueNgoai = mappedSchedules.stream()
                .map(s -> s.getCasualWage() != null ? s.getCasualWage() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // Công nợ = Toàn bộ doanh thu của các đám CHƯA NHẬN (không trừ tiền ứng)
        BigDecimal congNo = mappedSchedules.stream()
                .filter(s -> "CHƯA NHẬN".equals(s.getPaymentStatus()))
                .map(WorkScheduleSummaryResponse::getThanhTien)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // Số tiền đã nhận = Tổng doanh thu - Công nợ
        BigDecimal soTienDaNhan = tongTienDam.subtract(congNo);

        // Tiền thực tế đã trả/ứng cho nhân viên cố định (từ AdvancePayment)
        BigDecimal tongDaTraNhanVien = advancePaymentRepository.sumTotalAdvanceByDateRange(startDate, endDate);
        if (tongDaTraNhanVien == null) tongDaTraNhanVien = BigDecimal.ZERO;

        // Các khoản chi phí THỰC TẾ = Lương Thuê Ngoài (trừ luôn) + Tiền ĐÃ ỨNG/TRẢ cho NV cố định
        BigDecimal tongChi = tongLuongThueNgoai.add(tongDaTraNhanVien);

        // Tồn cuối kì = Tiền đã nhận - Tổng chi thực tế
        BigDecimal tonCuoiKi = soTienDaNhan.subtract(tongChi);

        return MonthlyOverviewResponse.builder()
                .month(month)
                .year(year)
                .schedules(mappedSchedules)
                .tongTienDam(tongTienDam)
                .tongTienTraNhanVien(tongTienTraNhanVien)
                .tongTienCat(tongTienCat)
                .tongLuongThueNgoai(tongLuongThueNgoai)
                .congNo(congNo)
                .soTienDaNhan(soTienDaNhan)
                .tongDaTraNhanVien(tongDaTraNhanVien)
                .tonCuoiKi(tonCuoiKi)
                .build();
    }

    @Transactional(readOnly = true)
    public List<EmployeeOverviewItem> getAllEmployeeOverviews(int month, int year) {
        LocalDate startDate = LocalDate.of(year, month, 1);
        LocalDate endDate = startDate.plusMonths(1);

        List<Employee> allEmployees = employeeRepository.findByIsDeletedFalseOrIsDeletedIsNull();
        if (allEmployees.isEmpty()) {
            return List.of();
        }

        // 1 query tổng lương theo từng nhân viên
        Map<String, BigDecimal> wageByEmp = new HashMap<>();
        for (Object[] row : timesheetRepository.sumWageGroupByEmployee(startDate, endDate)) {
            if (row[0] != null) {
                wageByEmp.put((String) row[0], row[1] != null ? (BigDecimal) row[1] : BigDecimal.ZERO);
            }
        }

        // 1 query tổng tạm ứng theo từng nhân viên
        Map<String, BigDecimal> advanceByEmp = new HashMap<>();
        for (Object[] row : advancePaymentRepository.sumAmountGroupByEmployee(startDate, endDate)) {
            if (row[0] != null) {
                advanceByEmp.put((String) row[0], row[1] != null ? (BigDecimal) row[1] : BigDecimal.ZERO);
            }
        }

        // Chỉ tính tiền cắt 1 lần duy nhất cho cả phucnd và quantv
        boolean hasProfitShareEmp = allEmployees.stream().anyMatch(e -> isProfitShareEmployee(e.getId()));
        BigDecimal totalHalfTienCat = hasProfitShareEmp
                ? calculateTotalHalfTienCat(startDate, endDate)
                : BigDecimal.ZERO;

        return allEmployees.stream().map(emp -> {
            BigDecimal totalWage = wageByEmp.getOrDefault(emp.getId(), BigDecimal.ZERO);
            BigDecimal totalAdvance = advanceByEmp.getOrDefault(emp.getId(), BigDecimal.ZERO);

            if (isProfitShareEmployee(emp.getId()) && totalHalfTienCat.compareTo(BigDecimal.ZERO) > 0) {
                totalWage = totalWage.add(totalHalfTienCat);
            }

            BigDecimal actualReceived = totalWage.subtract(totalAdvance);

            return EmployeeOverviewItem.builder()
                    .id(emp.getId())
                    .fullName(emp.getFullName())
                    .phoneNumber(emp.getPhoneNumber())
                    .totalWage(totalWage)
                    .totalAdvance(totalAdvance)
                    .actualReceived(actualReceived)
                    .build();
        }).collect(Collectors.toList());
    }
}
