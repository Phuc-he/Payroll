package com.f2r.payroll.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/css/**", "/js/**", "/style.css", "/app.js", "/login.html", "/favicon.png", "/manifest.json", "/sw.js").permitAll()
                // Admin-only endpoints
                .requestMatchers("/api/payroll/advance-payments/**").hasRole("ADMIN")
                .requestMatchers("/api/payroll/zalo/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/payroll/work-schedules/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/payroll/work-schedules/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/payroll/work-schedules/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/payroll/locations/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/payroll/locations/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/payroll/locations/**").hasRole("ADMIN")
                .requestMatchers("/api/payroll/auth/me").authenticated()
                .anyRequest().authenticated()
            )
            .formLogin(form -> form
                .loginPage("/login.html")
                .loginProcessingUrl("/login")
                .defaultSuccessUrl("/", true)
                .permitAll()
            )
            .logout(logout -> logout
                .logoutSuccessUrl("/login")
                .permitAll()
            );
        return http.build();
    }
}
