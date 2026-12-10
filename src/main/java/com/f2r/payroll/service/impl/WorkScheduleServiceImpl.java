package com.f2r.payroll.service.impl;

import com.f2r.payroll.dto.EmployeeShiftDetail;
import com.f2r.payroll.dto.EmployeeTimesheetRequest;
import com.f2r.payroll.dto.WorkScheduleRequest;
import com.f2r.payroll.dto.WorkScheduleSummaryResponse;
import com.f2r.payroll.entity.Employee;
import com.f2r.payroll.entity.Location;
import com.f2r.payroll.entity.Timesheet;
import com.f2r.payroll.entity.WorkSchedule;
import com.f2r.payroll.repository.EmployeeRepository;
import com.f2r.payroll.repository.LocationRepository;
import com.f2r.payroll.repository.WorkScheduleRepository;
import com.f2r.payroll.service.WorkScheduleService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class WorkScheduleServiceImpl implements WorkScheduleService {

    private final WorkScheduleRepository workScheduleRepository;
    private final LocationRepository locationRepository;
    private final EmployeeRepository employeeRepository;

    private void attachTimesheets(WorkSchedule workSchedule, List<EmployeeTimesheetRequest> employeeRequests) {
        if (employeeRequests == null || employeeRequests.isEmpty()) {
            return;
        }

        Set<String> empIds = new HashSet<>();
        for (EmployeeTimesheetRequest empReq : employeeRequests) {
            if (!empIds.add(empReq.getEmployeeId())) {
                throw new IllegalArgumentException("Duplicate employee in work schedule: " + empReq.getEmployeeId());
            }
        }

        // Batch-load toàn bộ nhân viên trong 1 câu query IN (...) thay vì N query findById
        Map<String, Employee> employeeMap = employeeRepository.findAllById(empIds).stream()
                .collect(Collectors.toMap(Employee::getId, Function.identity()));

        for (EmployeeTimesheetRequest empReq : employeeRequests) {
            Employee employee = employeeMap.get(empReq.getEmployeeId());
            if (employee == null) {
                throw new IllegalArgumentException("Employee not found: " + empReq.getEmployeeId());
            }

            Timesheet timesheet = Timesheet.builder()
                    .employee(employee)
                    .wage(empReq.getWage())
                    .build();

            workSchedule.addTimesheet(timesheet);
        }
    }

    @Transactional
    public WorkSchedule createWorkSchedule(WorkScheduleRequest request) {
        Location location = locationRepository.findById(request.getLocationId())
                .orElseThrow(() -> new IllegalArgumentException("Location not found"));

        WorkSchedule workSchedule = WorkSchedule.builder()
                .workDate(request.getWorkDate())
                .shift(request.getShift())
                .location(location)
                .unitPrice(request.getUnitPrice())
                .quantity(request.getQuantity())
                .mealAllowance(request.getMealAllowance())
                .casualWage(request.getCasualWage())
                .paymentStatus(request.getPaymentStatus())
                .build();

        attachTimesheets(workSchedule, request.getEmployees());

        return workScheduleRepository.save(workSchedule);
    }

    @Transactional
    public void updatePaymentStatus(Long scheduleId, String newStatus) {
        WorkSchedule ws = workScheduleRepository.findById(scheduleId)
                .orElseThrow(() -> new IllegalArgumentException("WorkSchedule not found"));
        ws.setPaymentStatus(newStatus);
        workScheduleRepository.save(ws);
    }

    @Transactional
    public void deleteWorkSchedule(Long scheduleId) {
        if (!workScheduleRepository.existsById(scheduleId)) {
            throw new IllegalArgumentException("WorkSchedule not found");
        }
        workScheduleRepository.deleteById(scheduleId);
    }

    @Transactional
    public WorkSchedule updateWorkSchedule(Long scheduleId, WorkScheduleRequest request) {
        WorkSchedule workSchedule = workScheduleRepository.findByIdWithDetails(scheduleId)
                .orElseThrow(() -> new IllegalArgumentException("WorkSchedule not found"));

        Location location = locationRepository.findById(request.getLocationId())
                .orElseThrow(() -> new IllegalArgumentException("Location not found"));

        workSchedule.setWorkDate(request.getWorkDate());
        workSchedule.setShift(request.getShift());
        workSchedule.setLocation(location);
        workSchedule.setUnitPrice(request.getUnitPrice());
        workSchedule.setQuantity(request.getQuantity());
        workSchedule.setMealAllowance(request.getMealAllowance());
        workSchedule.setCasualWage(request.getCasualWage());
        workSchedule.setPaymentStatus(request.getPaymentStatus());

        workSchedule.getTimesheets().clear();
        attachTimesheets(workSchedule, request.getEmployees());

        return workScheduleRepository.save(workSchedule);
    }

    @Transactional(readOnly = true)
    public WorkScheduleSummaryResponse getWorkScheduleSummary(Long scheduleId) {
        WorkSchedule ws = workScheduleRepository.findByIdWithDetails(scheduleId)
                .orElseThrow(() -> new IllegalArgumentException("WorkSchedule not found"));
        return mapToSummaryResponse(ws);
    }

    public WorkScheduleSummaryResponse mapToSummaryResponse(WorkSchedule ws) {
        BigDecimal thanhTien = ws.getUnitPrice().multiply(BigDecimal.valueOf(ws.getQuantity()));

        BigDecimal luongNhanVien = ws.getTimesheets().stream()
                .map(t -> t.getWage() != null ? t.getWage() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal mealAllowance = ws.getMealAllowance() != null ? ws.getMealAllowance() : BigDecimal.ZERO;
        BigDecimal casualWage = ws.getCasualWage() != null ? ws.getCasualWage() :
                (ws.getPrePaymentAmount() != null ? ws.getPrePaymentAmount() : BigDecimal.ZERO);

        // Tiền cắt = Doanh thu - Lương NV (cố định) - Lương NV (thuê ngoài) - Tiền ăn
        BigDecimal tienCat = thanhTien.subtract(luongNhanVien).subtract(casualWage).subtract(mealAllowance);

        List<EmployeeShiftDetail> employees = ws.getTimesheets().stream()
                .map(t -> EmployeeShiftDetail.builder()
                        .employeeId(t.getEmployee().getId())
                        .fullName(t.getEmployee().getFullName())
                        .wage(t.getWage())
                        .build())
                .collect(Collectors.toList());

        return WorkScheduleSummaryResponse.builder()
                .id(ws.getId())
                .workDate(ws.getWorkDate())
                .shift(ws.getShift())
                .locationName(ws.getLocation() != null ? ws.getLocation().getName() : "")
                .unitPrice(ws.getUnitPrice())
                .quantity(ws.getQuantity())
                .mealAllowance(mealAllowance)
                .casualWage(casualWage)
                .casualWorkerCount(Math.max(0, ws.getQuantity() - employees.size()))
                .paymentStatus(ws.getPaymentStatus())
                .thanhTien(thanhTien)
                .luongNhanVien(luongNhanVien)
                .tienCat(tienCat)
                .employees(employees)
                .build();
    }
}
