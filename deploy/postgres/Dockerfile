FROM postgres:17-bookworm
COPY --chmod=0755 init-secret.sh /usr/local/bin/init-secret
ENTRYPOINT ["/usr/local/bin/init-secret"]
CMD ["postgres"]
