package com.f2r.payroll.repository;

import com.f2r.payroll.entity.AdvancePayment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public interface AdvancePaymentRepository extends JpaRepository<AdvancePayment, Long> {

    @Query("""
        SELECT SUM(a.amount) FROM AdvancePayment a
        WHERE a.advanceDate >= :startDate AND a.advanceDate < :endDate
        """)
    BigDecimal sumTotalAdvanceByDateRange(
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Query("""
        SELECT a FROM AdvancePayment a
        WHERE a.employee.id = :employeeId
          AND a.advanceDate >= :startDate AND a.advanceDate < :endDate
        ORDER BY a.advanceDate ASC, a.id ASC
        """)
    List<AdvancePayment> findByEmployeeAndDateRange(
            @Param("employeeId") String employeeId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Query("""
        SELECT a.employee.id, SUM(a.amount)
        FROM AdvancePayment a
        WHERE a.advanceDate >= :startDate AND a.advanceDate < :endDate
        GROUP BY a.employee.id
        """)
    List<Object[]> sumAmountGroupByEmployee(
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);
}
